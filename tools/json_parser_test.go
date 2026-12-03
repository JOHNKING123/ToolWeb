package tools

import (
	"strings"
	"testing"
)

// 体验打磨第 26 轮：ParseJSON／CompressJSON 让 sortKeys／indent 真生效，
// 且保序、保重复键、数字 lexeme 不丢精度、字符串无 HTML 转义。

func TestParseJSONSortKeysAndIndent2(t *testing.T) {
	res, err := ParseJSON(`{"b":1,"a":{"d":4,"c":3}}`, true, "2")
	if err != nil {
		t.Fatalf("ParseJSON 出错: %v", err)
	}
	want := "{\n  \"a\": {\n    \"c\": 3,\n    \"d\": 4\n  },\n  \"b\": 1\n}"
	if res.Formatted != want {
		t.Errorf("排序+2空格 期望:\n%s\n实得:\n%s", want, res.Formatted)
	}
}

func TestParseJSONPreserveOrderAndIndent4(t *testing.T) {
	res, err := ParseJSON(`{"b":1,"a":{"d":4,"c":3}}`, false, "4")
	if err != nil {
		t.Fatalf("ParseJSON 出错: %v", err)
	}
	want := "{\n    \"b\": 1,\n    \"a\": {\n        \"d\": 4,\n        \"c\": 3\n    }\n}"
	if res.Formatted != want {
		t.Errorf("保序+4空格 期望:\n%s\n实得:\n%s", want, res.Formatted)
	}
}

func TestParseJSONIndentTabAndFallback(t *testing.T) {
	res, err := ParseJSON(`{"a":{"b":1}}`, false, "tab")
	if err != nil {
		t.Fatalf("ParseJSON(tab) 出错: %v", err)
	}
	want := "{\n\t\"a\": {\n\t\t\"b\": 1\n\t}\n}"
	if res.Formatted != want {
		t.Errorf("tab 缩进 期望 %q，实得 %q", want, res.Formatted)
	}

	// 未知／空值回落 4 空格（与旧恒定输出一致）
	for _, indent := range []string{"", "8", "spaces"} {
		res, err := ParseJSON(`{"a":1}`, false, indent)
		if err != nil {
			t.Fatalf("ParseJSON(%q) 出错: %v", indent, err)
		}
		if res.Formatted != "{\n    \"a\": 1\n}" {
			t.Errorf("缩进 %q 应回落 4 空格，实得 %q", indent, res.Formatted)
		}
	}
}

func TestCompressJSONSortKeys(t *testing.T) {
	res, err := CompressJSON(`{"b":1,"a":{"d":4,"c":3}}`, true)
	if err != nil {
		t.Fatalf("CompressJSON 出错: %v", err)
	}
	if res.Compressed != `{"a":{"c":3,"d":4},"b":1}` {
		t.Errorf("minify 排序 期望 %s，实得 %s", `{"a":{"c":3,"d":4},"b":1}`, res.Compressed)
	}

	res, err = CompressJSON("{\n  \"b\": 1,\n  \"a\": 2\n}", false)
	if err != nil {
		t.Fatalf("CompressJSON(保序) 出错: %v", err)
	}
	if res.Compressed != `{"b":1,"a":2}` {
		t.Errorf("minify 保序 期望 %s，实得 %s", `{"b":1,"a":2}`, res.Compressed)
	}
}

func TestParseJSONNumberLexemesPreserved(t *testing.T) {
	res, err := ParseJSON(`{"n":1e10,"m":1.0,"big":123456789012345678901234567890}`, false, "2")
	if err != nil {
		t.Fatalf("ParseJSON 出错: %v", err)
	}
	for _, lexeme := range []string{"1e10", "1.0", "123456789012345678901234567890"} {
		if !strings.Contains(res.Formatted, lexeme) {
			t.Errorf("数字 lexeme %s 未原样保留，输出: %s", lexeme, res.Formatted)
		}
	}
	// float64 中转会把 1e10 写成 10000000000、1.0 写成 1、big 丢精度
	if strings.Contains(res.Formatted, "10000000000") {
		t.Errorf("1e10 被 float64 中转改写，输出: %s", res.Formatted)
	}
}

func TestParseJSONNoHTMLEscape(t *testing.T) {
	res, err := ParseJSON(`{"s":"<a>&\"b\""}`, false, "2")
	if err != nil {
		t.Fatalf("ParseJSON 出错: %v", err)
	}
	if !strings.Contains(res.Formatted, `"<a>&\"b\""`) {
		t.Errorf("字符串应原样输出 <a>&，实得: %s", res.Formatted)
	}
	for _, esc := range []string{`\u003c`, `\u003e`, `\u0026`} {
		if strings.Contains(res.Formatted, esc) {
			t.Errorf("输出含 HTML 转义 %s: %s", esc, res.Formatted)
		}
	}
}

func TestParseJSONSortInsideArraysAndDuplicateKeys(t *testing.T) {
	res, err := ParseJSON(`[{"b":1,"a":2},{"d":3,"c":4}]`, true, "2")
	if err != nil {
		t.Fatalf("ParseJSON 出错: %v", err)
	}
	want := "[\n  {\n    \"a\": 2,\n    \"b\": 1\n  },\n  {\n    \"c\": 4,\n    \"d\": 3\n  }\n]"
	if res.Formatted != want {
		t.Errorf("数组内对象排序 期望:\n%s\n实得:\n%s", want, res.Formatted)
	}

	// 重复键全部保留；排序时同键相对序稳定
	res, err = ParseJSON(`{"b":1,"a":2,"b":3}`, true, "2")
	if err != nil {
		t.Fatalf("ParseJSON(重复键) 出错: %v", err)
	}
	want = "{\n  \"a\": 2,\n  \"b\": 1,\n  \"b\": 3\n}"
	if res.Formatted != want {
		t.Errorf("重复键排序 期望:\n%s\n实得:\n%s", want, res.Formatted)
	}

	res, err = ParseJSON(`{"b":1,"a":2,"b":3}`, false, "2")
	if err != nil {
		t.Fatalf("ParseJSON(重复键保序) 出错: %v", err)
	}
	want = "{\n  \"b\": 1,\n  \"a\": 2,\n  \"b\": 3\n}"
	if res.Formatted != want {
		t.Errorf("重复键保序 期望:\n%s\n实得:\n%s", want, res.Formatted)
	}
}

func TestParseJSONTopLevelShapes(t *testing.T) {
	cases := []struct {
		input string
		want  string
	}{
		{`[1,2,3]`, "[\n  1,\n  2,\n  3\n]"},
		{`42`, "42"},
		{`"hello"`, `"hello"`},
		{`true`, "true"},
		{`null`, "null"},
		{`{}`, "{}"},
		{`[]`, "[]"},
		{`{"a":{},"b":[]}`, "{\n  \"a\": {},\n  \"b\": []\n}"},
	}
	for _, c := range cases {
		res, err := ParseJSON(c.input, true, "2")
		if err != nil {
			t.Errorf("ParseJSON(%s) 出错: %v", c.input, err)
			continue
		}
		if res.Formatted != c.want {
			t.Errorf("ParseJSON(%s) 期望 %q，实得 %q", c.input, c.want, res.Formatted)
		}
	}
}

func TestParseJSONSortByDecodedKey(t *testing.T) {
	// "\u0062" 解码为 "b"，应排在 "a" 之后
	res, err := ParseJSON(`{"\u0062":1,"a":2}`, true, "2")
	if err != nil {
		t.Fatalf("ParseJSON 出错: %v", err)
	}
	want := "{\n  \"a\": 2,\n  \"b\": 1\n}"
	if res.Formatted != want {
		t.Errorf("按解码后键名排序 期望:\n%s\n实得:\n%s", want, res.Formatted)
	}
}

func TestParseJSONInvalidInput(t *testing.T) {
	invalid := []string{
		``,
		`   `,
		`{`,
		`{"a":}`,
		`{"a":1`,
		`[1,]`,
		`{"a":1} {"b":2}`,
		`not json`,
		`{"a":01}`,
		`'single'`,
	}
	for _, input := range invalid {
		if _, err := ParseJSON(input, true, "2"); err == nil {
			t.Errorf("ParseJSON(%q) 应报错，实得成功", input)
		}
		if _, err := CompressJSON(input, true); err == nil {
			t.Errorf("CompressJSON(%q) 应报错，实得成功", input)
		}
	}
}
