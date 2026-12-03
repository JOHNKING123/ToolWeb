package tools

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"sort"
	"strings"
	"time"
)

// JSONParserRequest represents the request structure for JSON parsing
type JSONParserRequest struct {
	Input string `json:"input"`
}

// JSONParserResponse represents the response structure for JSON parsing
type JSONParserResponse struct {
	Formatted string `json:"formatted"`
}

// JSONCompressResponse represents the response structure for JSON compression
type JSONCompressResponse struct {
	Compressed string `json:"compressed"`
}

type JSONResult struct {
	Formatted  string `json:"formatted"`
	Compressed string `json:"compressed"`
}

// jsonPair 是对象的一个键值对；对象以键值对切片表示，
// 以保留原始键序与重复键（map 中转会丢弃两者）。
type jsonPair struct {
	key   string
	value interface{}
}

type jsonObject struct {
	pairs []jsonPair
}

// parseOrderedJSON 用 token 流解析 JSON：
// 对象保留键序与重复键，数字以 json.Number 保存原始 lexeme 不丢精度。
func parseOrderedJSON(input string) (interface{}, error) {
	dec := json.NewDecoder(strings.NewReader(input))
	dec.UseNumber()
	value, err := readJSONValue(dec, 0)
	if err != nil {
		return nil, err
	}
	// 顶层值之后不得再有内容（空白除外）
	if _, err := dec.Token(); err != io.EOF {
		if err == nil {
			return nil, fmt.Errorf("unexpected data after top-level JSON value")
		}
		return nil, err
	}
	return value, nil
}

func readJSONValue(dec *json.Decoder, depth int) (interface{}, error) {
	if depth > 10000 {
		return nil, fmt.Errorf("JSON nesting too deep")
	}
	tok, err := dec.Token()
	if err != nil {
		return nil, err
	}
	switch t := tok.(type) {
	case json.Delim:
		switch t {
		case '{':
			obj := &jsonObject{}
			for dec.More() {
				ktok, err := dec.Token()
				if err != nil {
					return nil, err
				}
				key, ok := ktok.(string)
				if !ok {
					return nil, fmt.Errorf("expected object key")
				}
				val, err := readJSONValue(dec, depth+1)
				if err != nil {
					return nil, err
				}
				obj.pairs = append(obj.pairs, jsonPair{key: key, value: val})
			}
			if _, err := dec.Token(); err != nil {
				return nil, err
			}
			return obj, nil
		case '[':
			arr := []interface{}{}
			for dec.More() {
				val, err := readJSONValue(dec, depth+1)
				if err != nil {
					return nil, err
				}
				arr = append(arr, val)
			}
			if _, err := dec.Token(); err != nil {
				return nil, err
			}
			return arr, nil
		default:
			return nil, fmt.Errorf("unexpected delimiter %v", t)
		}
	case string, json.Number, bool, nil:
		return t, nil
	default:
		return nil, fmt.Errorf("unexpected token %T", tok)
	}
}

// sortJSONValue 对全部嵌套对象按解码后键名升序稳定排序；
// 数组顺序不变，重复键全部保留且相对序稳定。
func sortJSONValue(value interface{}) {
	switch t := value.(type) {
	case *jsonObject:
		sort.SliceStable(t.pairs, func(i, j int) bool {
			return t.pairs[i].key < t.pairs[j].key
		})
		for _, p := range t.pairs {
			sortJSONValue(p.value)
		}
	case []interface{}:
		for _, e := range t {
			sortJSONValue(e)
		}
	}
}

// jsonIndentUnit 把前端缩进选项映射为缩进字符串；未知／空值回落 4 空格。
func jsonIndentUnit(indent string) string {
	switch indent {
	case "2":
		return "  "
	case "4":
		return "    "
	case "tab":
		return "\t"
	default:
		return "    "
	}
}

// appendJSONString 写出 JSON 字符串且不做 HTML 转义
// （<、>、& 不变 \u003c 等，与旧 json.Indent 行为一致）。
func appendJSONString(buf *bytes.Buffer, s string) {
	var tmp bytes.Buffer
	enc := json.NewEncoder(&tmp)
	enc.SetEscapeHTML(false)
	_ = enc.Encode(s) // 字符串编码不会失败
	b := tmp.Bytes()
	buf.Write(b[:len(b)-1]) // 去掉 Encode 追加的换行
}

func writeJSONIndent(buf *bytes.Buffer, unit string, depth int) {
	for i := 0; i < depth; i++ {
		buf.WriteString(unit)
	}
}

func writeJSONValue(buf *bytes.Buffer, value interface{}, unit string, depth int, pretty bool) {
	switch t := value.(type) {
	case *jsonObject:
		if len(t.pairs) == 0 {
			buf.WriteString("{}")
			return
		}
		buf.WriteByte('{')
		for i, p := range t.pairs {
			if i > 0 {
				buf.WriteByte(',')
			}
			if pretty {
				buf.WriteByte('\n')
				writeJSONIndent(buf, unit, depth+1)
			}
			appendJSONString(buf, p.key)
			buf.WriteByte(':')
			if pretty {
				buf.WriteByte(' ')
			}
			writeJSONValue(buf, p.value, unit, depth+1, pretty)
		}
		if pretty {
			buf.WriteByte('\n')
			writeJSONIndent(buf, unit, depth)
		}
		buf.WriteByte('}')
	case []interface{}:
		if len(t) == 0 {
			buf.WriteString("[]")
			return
		}
		buf.WriteByte('[')
		for i, e := range t {
			if i > 0 {
				buf.WriteByte(',')
			}
			if pretty {
				buf.WriteByte('\n')
				writeJSONIndent(buf, unit, depth+1)
			}
			writeJSONValue(buf, e, unit, depth+1, pretty)
		}
		if pretty {
			buf.WriteByte('\n')
			writeJSONIndent(buf, unit, depth)
		}
		buf.WriteByte(']')
	case string:
		appendJSONString(buf, t)
	case json.Number:
		buf.WriteString(string(t))
	case bool:
		if t {
			buf.WriteString("true")
		} else {
			buf.WriteString("false")
		}
	case nil:
		buf.WriteString("null")
	}
}

// ParseJSON 格式化JSON字符串；sortKeys 为真时按键名排序，indent 决定缩进。
func ParseJSON(input string, sortKeys bool, indent string) (*JSONResult, error) {
	start := time.Now()
	defer func() {
		LogOperation("JSON解析器", "格式化JSON", time.Since(start), nil)
	}()

	LogInfo("JSON解析器", "开始解析JSON，输入长度: %d", len(input))

	value, err := parseOrderedJSON(input)
	if err != nil {
		LogError("JSON解析器", err, "JSON格式化失败")
		return nil, fmt.Errorf("JSON格式化失败: %v", err)
	}
	if sortKeys {
		sortJSONValue(value)
	}

	var prettyJSON bytes.Buffer
	writeJSONValue(&prettyJSON, value, jsonIndentUnit(indent), 0, true)

	LogInfo("JSON解析器", "JSON格式化成功，输出长度: %d", prettyJSON.Len())

	return &JSONResult{
		Formatted: prettyJSON.String(),
	}, nil
}

// CompressJSON 压缩JSON字符串；sortKeys 为真时按键名排序。
func CompressJSON(input string, sortKeys bool) (*JSONResult, error) {
	start := time.Now()
	defer func() {
		LogOperation("JSON解析器", "压缩JSON", time.Since(start), nil)
	}()

	LogInfo("JSON解析器", "开始压缩JSON，输入长度: %d", len(input))

	value, err := parseOrderedJSON(input)
	if err != nil {
		LogError("JSON解析器", err, "JSON压缩失败")
		return nil, fmt.Errorf("JSON压缩失败: %v", err)
	}
	if sortKeys {
		sortJSONValue(value)
	}

	var compressedJSON bytes.Buffer
	writeJSONValue(&compressedJSON, value, "", 0, false)

	LogInfo("JSON解析器", "JSON压缩成功，输出长度: %d", compressedJSON.Len())

	return &JSONResult{
		Compressed: compressedJSON.String(),
	}, nil
}
