package main

import (
	"bytes"
	"context"
	"fmt"
	"html/template"
	"io"
	"log"
	"net/http"
	"net/url"
	"os"
	"os/signal"
	"path/filepath"
	"runtime"
	"sort"
	"strconv"
	"strings"
	"syscall"
	"time"

	"toolweb/config"
	"toolweb/middleware"
	"toolweb/tools"

	"github.com/gin-gonic/gin"
	"gopkg.in/yaml.v3"
)

var (
	// 全局logger实例
	errorLogger  *log.Logger
	accessLogger *log.Logger
)

// 初始化日志
func initLoggers() error {
	// 创建logs目录（如果不存在）
	if err := os.MkdirAll("logs", 0755); err != nil {
		return fmt.Errorf("创建日志目录失败: %v", err)
	}

	// 打开错误日志文件
	errorFile, err := os.OpenFile(filepath.Join("logs", "error.log"), os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0666)
	if err != nil {
		return fmt.Errorf("打开错误日志文件失败: %v", err)
	}

	// 打开访问日志文件
	accessFile, err := os.OpenFile(filepath.Join("logs", "access.log"), os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0666)
	if err != nil {
		return fmt.Errorf("打开访问日志文件失败: %v", err)
	}

	// 初始化loggers
	errorLogger = log.New(errorFile, "[ERROR] ", log.LstdFlags|log.Lshortfile)
	accessLogger = log.New(accessFile, "[ACCESS] ", log.LstdFlags)

	return nil
}

// 自定义恢复中间件
func customRecovery() gin.HandlerFunc {
	return func(c *gin.Context) {
		defer func() {
			if err := recover(); err != nil {
				// 获取堆栈信息
				stack := make([]byte, 4096)
				stack = stack[:runtime.Stack(stack, false)]

				// 记录错误和堆栈信息
				errorLogger.Printf("发生Panic: %v\n堆栈信息:\n%s", err, stack)

				// 返回500错误
				c.AbortWithStatus(http.StatusInternalServerError)
			}
		}()
		c.Next()
	}
}

// 工具访问记录中间件
func toolAccessMiddleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		// 只对工具页面进行统计；HEAD 只探元数据，不计入工具访问
		if c.Request.Method == http.MethodGet && strings.HasPrefix(c.Request.URL.Path, "/tools/") &&
			!strings.HasPrefix(c.Request.URL.Path, "/tools/api/") &&
			!strings.HasPrefix(c.Request.URL.Path, "/tools/static/") &&
			c.Request.URL.Path != "/tools/index" &&
			c.Request.URL.Path != "/tools/tool-stats" {

			// 根据路径查找对应的工具名称
			toolName := tools.GetToolNameByPath(c.Request.URL.Path)

			if toolName != "" {
				// 记录工具访问
				ip := c.ClientIP()
				toolStats := tools.GetToolStats()
				toolStats.RecordToolAccess(ip, toolName)
			}
		}

		c.Next()
	}
}

// seoBaseURL 根据当前请求派生 SEO（sitemap/robots）使用的站点公开根地址，
// 以及工具页相对该根地址的路径前缀。
//
// scheme：优先取 X-Forwarded-Proto（Caddy 反代到本服务时为 https），
// 其次按 TLS 判断，本地直连为 http；host：取请求 Host；
// 挂载前缀：取挂载层注入的 X-ToolWeb-Mount-Prefix（/tool-web），
// 无注入时为空（直接访问）。
//
// 返回值：
//   - base：scheme://host + 挂载前缀，如 https://www.it-tool.eu.cc/tool-web；
//   - toolURLPrefix：挂载部署下工具页位于 base/<slug>，传 ""；
//     直接访问时工具页位于 base/tools/<slug>，传 "/tools"。
// 两种形态的 <loc> 均为当前访问路径下逐条可达的真实地址。
func seoBaseURL(c *gin.Context) (base, toolURLPrefix string) {
	scheme := "http"
	if proto := c.GetHeader("X-Forwarded-Proto"); proto != "" {
		if p := strings.ToLower(strings.TrimSpace(strings.Split(proto, ",")[0])); p == "https" || p == "http" {
			scheme = p
		}
	} else if c.Request.TLS != nil {
		scheme = "https"
	}
	host := c.Request.Host
	if host == "" {
		host = "localhost"
	}
	prefix := c.GetHeader(toolWebMountPrefixHeader)
	toolURLPrefix = "/tools"
	if prefix == toolWebMountPrefix {
		toolURLPrefix = ""
	} else {
		prefix = ""
	}
	return scheme + "://" + host + prefix, toolURLPrefix
}

// handleSitemap 生成并返回站点地图：200、application/xml、非空，
// <loc> 共 330 条（首页＋工具索引＋328 个工具）。
func handleSitemap(c *gin.Context) {
	base, toolURLPrefix := seoBaseURL(c)
	sitemap, err := tools.GenerateSitemap(base, toolURLPrefix)
	if err != nil {
		c.String(http.StatusInternalServerError, "生成sitemap失败")
		return
	}
	c.Header("Content-Type", "application/xml")
	c.Data(http.StatusOK, "application/xml", sitemap)
}

// handleRobotsTxt 生成并返回 robots.txt：200、text/plain、非空，
// 含 1 条 Sitemap 行，指向与当前访问路径同一地址的 sitemap。
func handleRobotsTxt(c *gin.Context) {
	base, _ := seoBaseURL(c)
	robots := tools.GenerateRobotsTxt(base)
	c.Header("Content-Type", "text/plain")
	c.String(http.StatusOK, robots)
}

// headWriter 供 HEAD 请求复用 GET handler 时使用：丢弃响应 body 并
// 计数真实字节数，状态行与响应头延后到 handler 结束后再写出，以便
// 按计数值补 Content-Length（等于对应 GET 的 body 字节数）。
// 只有 handler 显式写过 Content-Length（如 ServeContent）时才保留原值。
type headWriter struct {
	gin.ResponseWriter
	status  int
	written int64
}

func (w *headWriter) Write(b []byte) (int, error) {
	w.written += int64(len(b))
	return len(b), nil
}

func (w *headWriter) WriteString(s string) (int, error) {
	w.written += int64(len(s))
	return len(s), nil
}

// WriteHeader 只记录状态，不真正写出；由 headNoBody 在收尾时统一写出。
// 与 gin 原生 responseWriter 一致：非正状态码（如 c.Redirect 内部先调
// c.Status(-1)）直接忽略，否则 -1 会被当成最终状态写出。
func (w *headWriter) WriteHeader(statusCode int) {
	if statusCode > 0 && w.status == 0 {
		w.status = statusCode
	}
}

// WriteHeaderNow / Flush 均延后：HEAD 无 body，不提前刷头，
// 避免 Content-Length 未补齐就发出。
func (w *headWriter) WriteHeaderNow() {}

func (w *headWriter) Flush() {}

func (w *headWriter) Status() int {
	if w.status == 0 {
		return http.StatusOK
	}
	return w.status
}

func (w *headWriter) Size() int { return int(w.written) }

func (w *headWriter) Written() bool { return w.status != 0 || w.written > 0 }

// headNoBody 把一个 GET handler 复用于 HEAD：同状态、同响应头、空 body。
// 业务 handler 本身不感知 HEAD、不做任何改动；未知 slug 等仍按原逻辑返回 404。
func headNoBody(h gin.HandlerFunc) gin.HandlerFunc {
	return func(c *gin.Context) {
		orig := c.Writer
		hw := &headWriter{ResponseWriter: orig}
		c.Writer = hw
		completed := false
		defer func() {
			// 正常返回：刷出记录的状态与补齐的 Content-Length。
			// handler 中途 panic 且尚未写头时不刷头、把 c.Writer 还原后
			// 交由上层 recovery 中间件按原样写 500。
			if completed || hw.status != 0 {
				if hw.Header().Get("Content-Length") == "" {
					hw.Header().Set("Content-Length", strconv.FormatInt(hw.written, 10))
				}
				orig.WriteHeader(hw.Status())
			}
			c.Writer = orig
		}()
		h(c)
		completed = true
	}
}

func main() {
	// 初始化日志
	if err := initLoggers(); err != nil {
		log.Fatalf("初始化日志失败: %v", err)
	}

	// 设置gin的日志输出
	gin.DefaultWriter = accessLogger.Writer()
	gin.DefaultErrorWriter = errorLogger.Writer()

	// 记录启动信息
	accessLogger.Printf("服务启动于 %s", time.Now().Format("2006-01-02 15:04:05"))

	// 初始化访客统计
	tools.InitVisitorStats()

	// 初始化测试应用配置
	if err := tools.InitTestApps(); err != nil {
		log.Printf("初始化测试应用配置失败: %v", err)
	}

	// 创建智能限流器 - 使用默认配置
	rateLimitConfig := config.GetDefaultRateLimitConfig()
	smartRateLimiter := middleware.NewSmartRateLimiter(rateLimitConfig)

	// 输出限流配置信息
	log.Printf("限流配置: 普通=%d次/分钟, API=%d次/分钟, 严格=%d次/分钟",
		rateLimitConfig.GeneralLimit, rateLimitConfig.APILimit, rateLimitConfig.StrictLimit)

	router := gin.Default()

	// 添加自定义恢复中间件
	router.Use(customRecovery())

	// 添加智能限流中间件
	router.Use(middleware.SmartRateLimitMiddleware(smartRateLimiter))

	// 自定义模板函数
	router.SetFuncMap(template.FuncMap{
		"add": func(a, b int) int {
			return a + b
		},
		"isLast": func(index int, slice interface{}) bool {
			switch s := slice.(type) {
			case []tools.Tool:
				return index == len(s)-1
			default:
				return true
			}
		},
		"formatFileSize": func(bytes int64) string {
			if bytes == 0 {
				return "0 B"
			}
			const unit = 1024
			if bytes < unit {
				return fmt.Sprintf("%d B", bytes)
			}
			div, exp := int64(unit), 0
			for n := bytes / unit; n >= unit; n /= unit {
				div *= unit
				exp++
			}
			return fmt.Sprintf("%.1f %cB", float64(bytes)/float64(div), "KMGTPE"[exp])
		},
	})

	// 加载HTML模板
	router.LoadHTMLGlob("templates/*")

	// 静态文件服务 - 修改为 /tools/static/
	router.Static("/tools/static", "./static")

	// favicon 兜底路由：无 rel="icon" 时浏览器默认请求 /favicon.ico，
	// 挂载形态下 /tool-web/favicon.ico 经 mount 改写为 /tools/favicon.ico；
	// 两路径均直出 static/favicon.ico，避免 404 与控制台报错。
	handleFavicon := func(c *gin.Context) {
		c.Header("Content-Type", "image/x-icon")
		c.File("./static/favicon.ico")
	}
	router.GET("/tools/favicon.ico", handleFavicon)
	router.HEAD("/tools/favicon.ico", headNoBody(handleFavicon))
	router.GET("/favicon.ico", handleFavicon)
	router.HEAD("/favicon.ico", headNoBody(handleFavicon))

	// 模拟展示文件服务
	router.Static("/tools/mock", "./mock_file")

	// 添加访客统计中间件（只对首页进行统计；HEAD 只探元数据，不计入访客）
	router.Use(func(c *gin.Context) {
		// 只对首页路由进行统计
		if c.Request.Method == http.MethodGet && (c.Request.URL.Path == "/" || c.Request.URL.Path == "/tools/index") {
			middleware.VisitorStats(tools.GetVisitorStats())(c)
		} else {
			c.Next()
		}
	})

	// 添加工具访问记录中间件
	router.Use(toolAccessMiddleware())

	// 测试应用下载页面路由
	router.GET("/tools/my-test-app", tools.HandleMyTestApp)
	router.HEAD("/tools/my-test-app", headNoBody(tools.HandleMyTestApp))
	router.GET("/tools/my-test-app/download/:id", tools.HandleTestAppDownload)
	router.HEAD("/tools/my-test-app/download/:id", headNoBody(tools.HandleTestAppDownload))
	router.GET("/tools/my-test-app/detail/:id", tools.HandleTestAppDetail)
	router.HEAD("/tools/my-test-app/detail/:id", headNoBody(tools.HandleTestAppDetail))
	router.GET("/tools/my-test-app/screenshots/*filepath", tools.HandleTestAppScreenshots)
	router.HEAD("/tools/my-test-app/screenshots/*filepath", headNoBody(tools.HandleTestAppScreenshots))

	// 页面路由
	handleHome := func(c *gin.Context) {
		categories := tools.GetCategories()

		// 获取基于统计的热门工具，如果没有统计数据则使用默认热门工具
		popularTools := tools.GetToolStats().GetMostPopularTools(6)
		if len(popularTools) == 0 {
			// 默认显示 JSON解析器、正则表达式测试、Cron表达式解析
			popularTools = tools.GetDefaultPopularTools()
		}

		// 获取访客统计信息
		stats := tools.GetVisitorStats().GetStats()

		c.HTML(http.StatusOK, "index", gin.H{
			"Categories":    categories,
			"PopularTools":  popularTools,
			"NewTools":      tools.GetNewTools(),
			"TotalVisitors": stats["total_visitors"],
			"TodayVisitors": stats["today_visitors"],
		})
	}
	router.GET("/", handleHome)
	router.HEAD("/", headNoBody(handleHome))
	// 电子书路由组
	ebookGroup := router.Group("/ebook")
	{
		// 登录相关路由 - 不需要权限验证
		ebookGroup.GET("/login", func(c *gin.Context) {
			next := safeLoginRedirect(c.Query("next"))
			message := "请登录以访问电子书资源"
			if strings.HasPrefix(next, "/tools/personal") {
				message = "请登录以访问个人工具"
			}
			c.HTML(http.StatusOK, "login", gin.H{
				"Next":         next,
				"LoginMessage": message,
			})
		})

		ebookGroup.POST("/login", func(c *gin.Context) {
			username := c.PostForm("username")
			password := c.PostForm("password")
			next := safeLoginRedirect(c.PostForm("next"))

			if middleware.ValidateCredentials(username, password) {
				// 设置 session cookie
				c.SetCookie("session", middleware.SessionValue(), 3600, "/", "", false, true)
				c.Redirect(http.StatusFound, next)
				return
			}

			c.HTML(http.StatusOK, "login", gin.H{
				"error":        "用户名或密码错误",
				"Next":         next,
				"LoginMessage": "请登录以继续",
			})
		})

		ebookGroup.GET("/logout", func(c *gin.Context) {
			c.SetCookie("session", "", -1, "/", "", false, true)
			c.Redirect(http.StatusFound, "/ebook/login")
		})

		// 需要权限验证的路由
		auth := ebookGroup.Group("/", middleware.AuthRequired())
		{
			// 电子书首页
			auth.GET("index", func(c *gin.Context) {
				bm := tools.GetBookManager()
				categories := bm.GetAllCategories()
				recentBooks := bm.GetRecentBooks(8)

				c.HTML(http.StatusOK, "ebook_index", gin.H{
					"Categories":  categories,
					"RecentBooks": recentBooks,
				})
			})

			// 电子书搜索
			auth.GET("search", func(c *gin.Context) {
				keyword := c.Query("keyword")
				bm := tools.GetBookManager()
				results := bm.SearchBooks(keyword)
				categories := bm.GetAllCategories()

				c.HTML(http.StatusOK, "ebook_index", gin.H{
					"Categories":  categories,
					"RecentBooks": results,
					"SearchTerm":  keyword,
				})
			})

			// 电子书分类页
			auth.GET("category/:id", func(c *gin.Context) {
				category := c.Param("id")
				bm := tools.GetBookManager()
				books := bm.GetBooksByCategory(category)
				categories := bm.GetAllCategories()

				c.HTML(http.StatusOK, "ebook_index", gin.H{
					"Categories":      categories,
					"RecentBooks":     books,
					"CurrentCategory": category,
				})
			})

			// 电子书下载
			auth.GET("download/:id", func(c *gin.Context) {
				bookID := c.Param("id")
				bm := tools.GetBookManager()
				book := bm.GetBookByID(bookID)

				if book == nil {
					c.JSON(http.StatusNotFound, gin.H{
						"status":  "error",
						"message": "书籍不存在",
					})
					return
				}

				// 检查文件是否存在
				if _, err := os.Stat(book.FilePath); os.IsNotExist(err) {
					c.JSON(http.StatusNotFound, gin.H{
						"status":  "error",
						"message": "文件不存在",
					})
					return
				}

				// 设置下载文件名
				filename := url.QueryEscape(book.Title + book.FileType)
				c.Header("Content-Disposition", "attachment; filename*=UTF-8''"+filename)
				c.Header("Content-Description", "File Transfer")
				c.Header("Content-Type", "application/octet-stream")
				c.Header("Content-Transfer-Encoding", "binary")
				c.Header("Expires", "0")
				c.Header("Cache-Control", "must-revalidate")
				c.Header("Pragma", "public")

				c.File(book.FilePath)
			})

			// 刷新电子书列表 - 需要管理员权限
			auth.POST("refresh", middleware.AdminRequired(), func(c *gin.Context) {
				bm := tools.GetBookManager()
				err := bm.LoadBooks()
				if err != nil {
					c.JSON(http.StatusInternalServerError, gin.H{
						"status":  "error",
						"message": "刷新失败: " + err.Error(),
					})
					return
				}

				c.JSON(http.StatusOK, gin.H{
					"status":  "success",
					"message": "刷新成功",
				})
			})
		}
	}

	// 工具首页路由
	handleToolsIndex := func(c *gin.Context) {
		categories := tools.GetCategories()

		// 获取基于统计的热门工具，如果没有统计数据则使用默认热门工具
		popularTools := tools.GetToolStats().GetMostPopularTools(6)
		if len(popularTools) == 0 {
			// 默认显示 JSON解析器、正则表达式测试、Cron表达式解析、Base64
			popularTools = tools.GetDefaultPopularTools()
		}

		// 获取访客统计信息
		stats := tools.GetVisitorStats().GetStats()

		c.HTML(http.StatusOK, "index", gin.H{
			"Categories":    categories,
			"PopularTools":  popularTools,
			"NewTools":      tools.GetNewTools(),
			"TotalVisitors": stats["total_visitors"],
			"TodayVisitors": stats["today_visitors"],
		})
	}
	router.GET("/tools/index", handleToolsIndex)
	router.HEAD("/tools/index", headNoBody(handleToolsIndex))

	// 个人工具中心及文件管理
	personal := router.Group("/tools/personal", middleware.AuthRequired())
	tools.RegisterPersonalUtilities(personal)
	tools.RegisterTransferSessions(router, personal)
	{
		personal.GET("", func(c *gin.Context) {
			c.HTML(http.StatusOK, "personal_tools", gin.H{
				"Categories":    tools.GetCategories(),
				"PersonalTools": tools.GetPersonalTools(),
			})
		})
		personal.GET("/files", tools.HandlePersonalFilesPage)
		personal.GET("/files/api/list", tools.HandlePersonalFileList)
		personal.POST("/files/api/upload", tools.HandlePersonalFileUpload)
		personal.POST("/files/api/folder", tools.HandlePersonalFolderCreate)
		personal.POST("/files/api/rename", tools.HandlePersonalFileRename)
		personal.POST("/files/api/delete", tools.HandlePersonalFileDelete)
		personal.POST("/files/api/share", tools.HandlePersonalFileShare)
		personal.GET("/files/content", tools.HandlePersonalFileContent)
	}

	// 分享链接通过随机令牌访问，无需登录。
	router.GET("/share/personal-files/:token", tools.HandlePersonalFileSharedContent)
	router.HEAD("/share/personal-files/:token", headNoBody(tools.HandlePersonalFileSharedContent))

	// SEO相关路由
	//
	// sitemap/robots 的 base 按当前请求派生（见 seoBaseURL），不再写死域名。
	// 除根路径外另注册 /tools/sitemap.xml 与 /tools/robots.txt：gin 的静态
	// 路由优先于 /tools/:tool 参数路由，二者不再落入工具页 handler；同时
	// /tool-web/sitemap.xml 经挂载层改写为 /tools/sitemap.xml 后亦由此 serve。
	router.GET("/sitemap.xml", handleSitemap)
	router.HEAD("/sitemap.xml", headNoBody(handleSitemap))
	router.GET("/robots.txt", handleRobotsTxt)
	router.HEAD("/robots.txt", headNoBody(handleRobotsTxt))
	router.GET("/tools/sitemap.xml", handleSitemap)
	router.HEAD("/tools/sitemap.xml", headNoBody(handleSitemap))
	router.GET("/tools/robots.txt", handleRobotsTxt)
	router.HEAD("/tools/robots.txt", headNoBody(handleRobotsTxt))

	// 工具统计管理页面
	handleToolStats := func(c *gin.Context) {
		toolStats := tools.GetToolStats()
		stats := toolStats.GetStats()

		// 获取热门工具和访问次数
		popularTools := toolStats.GetMostPopularTools(10)

		c.HTML(http.StatusOK, "tool_stats", gin.H{
			"Stats":        stats,
			"PopularTools": popularTools,
			"ToolCounts":   toolStats.ToolCounts, // 直接使用，避免手动锁操作
		})
	}
	router.GET("/tools/tool-stats", handleToolStats)
	router.HEAD("/tools/tool-stats", headNoBody(handleToolStats))

	// 限流统计管理页面
	handleRateLimitStats := func(c *gin.Context) {
		// 获取限流统计信息
		limiterStats := smartRateLimiter.GetLimiterStats()

		// 获取访客统计信息
		visitorStats := tools.GetVisitorStats().GetStats()

		c.JSON(http.StatusOK, gin.H{
			"success":       true,
			"rate_limit":    limiterStats,
			"visitor_stats": visitorStats,
			"timestamp":     time.Now().Unix(),
		})
	}
	router.GET("/tools/rate-limit-stats", handleRateLimitStats)
	router.HEAD("/tools/rate-limit-stats", headNoBody(handleRateLimitStats))

	// 搜索功能路由
	handleSearch := func(c *gin.Context) {
		query := c.Query("q")
		if query == "" {
			// 空 q 回首页：落点用 /tools/index 而不用 "/"——挂载层只改写
			// /tools/ 前缀的 Location，"/" 在 /tool-web 下会落到域名根
			// （挂载外）；/tools/index 会被改写回 /tool-web/index。
			// 根路由 /search 与 /tools/search 共用本 handler，落点一致。
			c.Redirect(http.StatusFound, "/tools/index")
			return
		}

		// 搜索工具
		categories := tools.GetCategories()
		var results []tools.Tool

		for _, category := range categories {
			for _, tool := range category.Tools {
				if strings.Contains(strings.ToLower(tool.Name), strings.ToLower(query)) ||
					strings.Contains(strings.ToLower(tool.Description), strings.ToLower(query)) {
					results = append(results, tool)
				}
			}
		}

		// 获取访客统计信息
		stats := tools.GetVisitorStats().GetStats()

		c.HTML(http.StatusOK, "index", gin.H{
			"Categories":    categories,
			"PopularTools":  results,
			"NewTools":      []tools.Tool{},
			"SearchQuery":   query,
			"SearchResults": len(results),
			"TotalVisitors": stats["total_visitors"],
			"TodayVisitors": stats["today_visitors"],
		})
	}
	router.GET("/search", handleSearch)
	router.HEAD("/search", headNoBody(handleSearch))

	// 工具页面路由
	handleToolPage := func(c *gin.Context) {
		tool := c.Param("tool")
		// 将连字符转换为下划线
		templateName := strings.ReplaceAll(tool, "-", "_")

		// 检查工具是否存在：以 categories 注册为准。
		// 注意：禁止用 router.HTMLRender.Instance(templateName, nil) == nil
		// 判断——multitemplate 对缺失模板返回非 nil 实例，该检查永不成立，
		// 曾导致未知 slug 走 c.HTML(200, ...) 渲染出 200 空 body，
		// c.String(404, "工具不存在") 的分支从未走到。
		if tools.GetToolNameByPath("/tools/"+tool) == "" {
			c.String(http.StatusNotFound, "工具不存在")
			return
		}

		cats := tools.GetCategories()
		// fmt.Printf("[debug] tools.GetCategories() 返回 %d 个分类，内容示例: %+v\n", len(cats), cats)

		c.HTML(http.StatusOK, templateName, gin.H{
			"Categories": cats,
		})
	}
	router.GET("/tools/:tool", handleToolPage)
	router.HEAD("/tools/:tool", headNoBody(handleToolPage))

	// API 路由 - 修改为 /tools/api/
	api := router.Group("/tools/api")
	{
		// 获取工具统计数据
		api.GET("/stats", func(c *gin.Context) {
			toolStats := tools.GetToolStats()
			stats := toolStats.GetStats()
			popularTools := toolStats.GetMostPopularTools(10)

			c.JSON(http.StatusOK, gin.H{
				"success":      true,
				"stats":        stats,
				"popularTools": popularTools,
			})
		})
		// 导航下拉工具清单（懒加载数据源，体验打磨第 33 轮）
		api.GET("/tools-nav", func(c *gin.Context) {
			type navTool struct {
				Name        string `json:"name"`
				Path        string `json:"path"`
				Icon        string `json:"icon"`
				New         bool   `json:"new"`
				Description string `json:"description"`
			}
			type navCategory struct {
				ID    string    `json:"id"`
				Name  string    `json:"name"`
				Icon  string    `json:"icon"`
				Tools []navTool `json:"tools"`
			}
			cats := tools.GetCategories()
			out := make([]navCategory, 0, len(cats))
			for _, cat := range cats {
				nc := navCategory{
					ID:    cat.ID,
					Name:  cat.Name,
					Icon:  cat.Icon,
					Tools: make([]navTool, 0, len(cat.Tools)),
				}
				for _, t := range cat.Tools {
					nc.Tools = append(nc.Tools, navTool{
						Name:        t.Name,
						Path:        t.Path,
						Icon:        t.Icon,
						New:         t.New,
						Description: t.Description,
					})
				}
				out = append(out, nc)
			}
			c.Header("Cache-Control", "public, max-age=3600")
			c.JSON(http.StatusOK, gin.H{"categories": out})
		})
		// JSON 解析器
		api.POST("/json/format", func(c *gin.Context) {
			var req struct {
				JSON     string `json:"json"`
				SortKeys bool   `json:"sortKeys"`
				Indent   string `json:"indent"`
			}
			if err := c.BindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"status":  "error",
					"message": "无效的请求数据: " + err.Error(),
				})
				return
			}

			if req.JSON == "" {
				c.JSON(http.StatusBadRequest, gin.H{
					"status":  "error",
					"message": "JSON 输入不能为空",
				})
				return
			}

			result, err := tools.ParseJSON(req.JSON, req.SortKeys, req.Indent)
			if err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "JSON 解析错误: " + err.Error(),
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"result":  result.Formatted,
			})
		})

		// JSON 解析器 - 压缩
		api.POST("/json/minify", func(c *gin.Context) {
			var req struct {
				JSON     string `json:"json"`
				SortKeys bool   `json:"sortKeys"`
			}
			if err := c.BindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "无效的请求数据: " + err.Error(),
				})
				return
			}

			if req.JSON == "" {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "JSON 输入不能为空",
				})
				return
			}

			result, err := tools.CompressJSON(req.JSON, req.SortKeys)
			if err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "JSON 压缩错误: " + err.Error(),
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"result":  result.Compressed,
			})
		})

		// XML 格式化
		api.POST("/xml/format", func(c *gin.Context) {
			var req tools.XMLRequest
			if err := c.BindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "无效的请求数据: " + err.Error(),
				})
				return
			}

			result, err := tools.ParseXML(&req)
			if err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   err.Error(),
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"result":  result.Formatted,
			})
		})

		// XML 压缩
		api.POST("/xml/minify", func(c *gin.Context) {
			var req tools.XMLRequest
			if err := c.BindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "无效的请求数据: " + err.Error(),
				})
				return
			}

			result, err := tools.MinifyXML(&req)
			if err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   err.Error(),
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"result":  result.Minified,
			})
		})

		// SQL 格式化
		api.POST("/sql/format", func(c *gin.Context) {
			var req struct {
				SQL       string `json:"sql"`
				Input     string `json:"input"`
				Uppercase bool   `json:"uppercase"`
				Dialect   string `json:"dialect"`
				Indent    string `json:"indent"`
			}
			if err := c.BindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "无效的请求数据",
				})
				return
			}

			// 兼容 sql 或 input 字段
			input := req.SQL
			if input == "" {
				input = req.Input
			}
			if strings.TrimSpace(input) == "" {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "SQL 语句不能为空",
				})
				return
			}

			// TODO: 可根据 req.Uppercase, req.Dialect, req.Indent 做进一步格式化
			result, err := tools.FormatSQL(input)
			if err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   err.Error(),
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"result":  result.Formatted,
			})
		})

		// SQL 压缩
		api.POST("/sql/minify", func(c *gin.Context) {
			var req struct {
				SQL   string `json:"sql"`
				Input string `json:"input"`
			}
			if err := c.BindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "无效的请求数据",
				})
				return
			}
			input := req.SQL
			if input == "" {
				input = req.Input
			}
			if strings.TrimSpace(input) == "" {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "SQL 语句不能为空",
				})
				return
			}
			result := tools.MinifySQL(input)
			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"result":  result,
			})
		})

		// Base64 编码
		api.POST("/base64/encode", func(c *gin.Context) {
			var req tools.Base64Request
			if err := c.BindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"status":  "error",
					"message": "无效的请求数据",
				})
				return
			}

			result := tools.EncodeBase64(req.Input)
			c.JSON(http.StatusOK, gin.H{
				"status": "success",
				"output": result.Output,
			})
		})

		// Base64 解码
		api.POST("/base64/decode", func(c *gin.Context) {
			var req tools.Base64Request
			if err := c.BindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"status":  "error",
					"message": "无效的请求数据",
				})
				return
			}

			result, err := tools.DecodeBase64(req.Input)
			if err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"status":  "error",
					"message": "Base64 解码错误: " + err.Error(),
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"status": "success",
				"output": result.Output,
			})
		})

		// URL 编码
		api.POST("/url-encode/encode", func(c *gin.Context) {
			var req tools.URLEncodeRequest
			if err := c.BindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"status":  "error",
					"message": "无效的请求数据",
				})
				return
			}

			result := tools.EncodeURL(req.Input)
			c.JSON(http.StatusOK, gin.H{
				"status": "success",
				"output": result.Output,
			})
		})

		// URL 解码
		api.POST("/url-encode/decode", func(c *gin.Context) {
			var req tools.URLEncodeRequest
			if err := c.BindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"status":  "error",
					"message": "无效的请求数据",
				})
				return
			}

			result, err := tools.DecodeURL(req.Input)
			if err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"status":  "error",
					"message": err.Error(),
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"status": "success",
				"output": result.Output,
			})
		})

		// 正则表达式测试
		api.POST("/regex-tester", func(c *gin.Context) {
			var req tools.RegexRequest
			if err := c.BindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"status":  "error",
					"message": "无效的请求数据",
				})
				return
			}

			result, err := tools.TestRegex(req.Pattern, req.Text)
			if err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"status":  "error",
					"message": "正则表达式错误: " + err.Error(),
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"status":  "success",
				"matches": result.Matches,
			})
		})

		// Cron 表达式解析
		api.POST("/cron-parser", func(c *gin.Context) {
			var req tools.CronRequest
			if err := c.BindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"status":  "error",
					"message": "无效的请求数据",
				})
				return
			}

			result := tools.ParseCron(req.Expression)
			c.JSON(http.StatusOK, result)
		})

		// JWT 解析
		api.POST("/jwt-parser", func(c *gin.Context) {
			var req tools.JWTParserRequest
			if err := c.BindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"status":  "error",
					"message": "无效的请求数据",
				})
				return
			}

			result := tools.ParseJWT(req.Token)

			if result.IsValid {
				c.JSON(http.StatusOK, gin.H{
					"status":    "success",
					"header":    result.Header,
					"payload":   result.Payload,
					"signature": result.Signature,
				})
			} else {
				c.JSON(http.StatusBadRequest, gin.H{
					"status": "error",
					"error":  result.Error,
				})
			}
		})

		// 文本比较
		api.POST("/text-diff", func(c *gin.Context) {
			var req tools.TextDiffRequest
			if err := c.BindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"status":  "error",
					"message": "无效的请求数据",
				})
				return
			}

			result := tools.CompareTexts(req.Text1, req.Text2)
			c.JSON(http.StatusOK, gin.H{
				"status": "success",
				"diffs":  result.Diffs,
			})
		})

		// Markdown 预览
		api.POST("/markdown/render", func(c *gin.Context) {
			var req tools.MarkdownRequest
			if err := c.BindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "无效的请求数据",
				})
				return
			}

			result := tools.RenderMarkdown(&req)
			c.JSON(http.StatusOK, result)
		})

		// Markdown 导出
		api.POST("/markdown/export", func(c *gin.Context) {
			var req tools.MarkdownRequest
			if err := c.BindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "无效的请求数据",
				})
				return
			}

			html, err := tools.ExportMarkdown(&req)
			if err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   err.Error(),
				})
				return
			}

			c.Header("Content-Type", "text/html")
			c.Header("Content-Disposition", "attachment; filename=markdown-export.html")
			c.Data(http.StatusOK, "text/html", html)
		})

		// JSON/YAML 转换
		api.POST("/json-yaml", func(c *gin.Context) {
			var req tools.JSONYAMLRequest
			if err := c.BindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"status":  "error",
					"message": "无效的请求数据",
				})
				return
			}

			result, err := tools.ConvertJSONYAML(req.Input, req.Type)
			if err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"status":  "error",
					"message": err.Error(),
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"status": "success",
				"output": result.Output,
			})
		})

		// YAML 格式化
		api.POST("/yaml/format", func(c *gin.Context) {
			var req struct {
				Yaml      string `json:"yaml"`
				Indent    string `json:"indent"`
				SortKeys  bool   `json:"sortKeys"`
				FlowStyle bool   `json:"flowStyle"`
			}
			if err := c.BindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "无效的请求数据",
				})
				return
			}

			if req.Yaml == "" {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "YAML 内容不能为空",
				})
				return
			}

			// 设置默认缩进
			indent := 2
			if req.Indent != "" {
				if i, err := strconv.Atoi(req.Indent); err == nil {
					indent = i
				}
			}

			// 解析 YAML
			var data interface{}
			if err := yaml.Unmarshal([]byte(req.Yaml), &data); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   fmt.Sprintf("YAML 解析失败: %v", err),
				})
				return
			}

			// 如果启用了键排序，对 map 进行排序
			if req.SortKeys {
				data = sortMapKeys(data)
			}

			// 编码 YAML
			var buf bytes.Buffer
			encoder := yaml.NewEncoder(&buf)
			encoder.SetIndent(indent)

			if err := encoder.Encode(data); err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   fmt.Sprintf("YAML 编码失败: %v", err),
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"result":  buf.String(),
			})
		})

		// 二维码API
		api.POST("/qrcode", func(c *gin.Context) {
			var req struct {
				Text    string `json:"text"`
				Size    int    `json:"size"`
				FgColor string `json:"fgColor"`
				BgColor string `json:"bgColor"`
			}
			if err := c.BindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "无效的请求数据",
				})
				return
			}

			img, err := tools.GenerateQRCodeAdvanced(req.Text, req.Size, req.FgColor, req.BgColor, nil)
			if err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   err.Error(),
				})
				return
			}

			c.Header("Content-Type", "image/png")
			c.Writer.Write(img)
		})

		api.POST("/qrcode/decode", func(c *gin.Context) {
			file, _, err := c.Request.FormFile("file")
			if err != nil {
				c.JSON(http.StatusBadRequest, gin.H{"success": false, "error": "文件上传失败"})
				return
			}
			defer file.Close()
			content, err := tools.DecodeQRCode(file)
			if err != nil {
				c.JSON(http.StatusOK, gin.H{"success": false, "error": err.Error()})
				return
			}
			c.JSON(http.StatusOK, gin.H{"success": true, "content": content})
		})

		// 条形码生成器API
		api.POST("/barcode", func(c *gin.Context) {
			var req tools.BarcodeRequest
			if err := c.BindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "无效的请求数据",
				})
				return
			}

			result := tools.GenerateBarcode(&req)
			if result.Success {
				c.JSON(http.StatusOK, gin.H{
					"success": true,
					"image":   result.Image,
				})
			} else {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   result.Error,
				})
			}
		})

		// 注册图片打水印 API
		api.POST("/watermark", func(c *gin.Context) {
			file, err := c.FormFile("file")
			if err != nil {
				c.String(400, "图片文件获取失败")
				return
			}
			src, err := file.Open()
			if err != nil {
				c.String(500, "文件打开失败")
				return
			}
			defer src.Close()

			tmpInput := filepath.Join(os.TempDir(), fmt.Sprintf("input_%d%s", time.Now().UnixNano(), filepath.Ext(file.Filename)))
			out, err := os.Create(tmpInput)
			if err != nil {
				c.String(500, "临时文件创建失败")
				return
			}
			io.Copy(out, src)
			out.Close()

			text := c.PostForm("text")
			font := c.PostForm("font")
			if font == "" {
				font = "DejaVuSans.ttf"
			}
			fontPath := filepath.Join("static", "ttf", font)

			// 获取字体大小
			fontSize, _ := strconv.ParseFloat(c.PostForm("fontSize"), 64)
			if fontSize == 0 {
				fontSize = 12
			}

			// 获取字体颜色
			fontColor := c.PostForm("fontColor")
			if fontColor == "" {
				fontColor = "#ffffff"
			}

			opacity, _ := strconv.ParseFloat(c.PostForm("opacity"), 32)
			if opacity == 0 {
				opacity = 0.25
			}
			margin, _ := strconv.Atoi(c.PostForm("margin"))
			if margin == 0 {
				margin = 10
			}

			// 获取水印重复选项
			repeat := c.PostForm("repeat") == "true"

			tmpOutput := filepath.Join(os.TempDir(), fmt.Sprintf("output_%d.jpg", time.Now().UnixNano()))
			defer os.Remove(tmpInput)
			defer os.Remove(tmpOutput)

			err = tools.AddTextWatermark(tmpInput, tmpOutput, text, fontPath, fontSize, fontColor, opacity, margin, repeat)
			if err != nil {
				c.String(500, "水印处理失败: "+err.Error())
				return
			}

			c.File(tmpOutput)
		})

		// 注册字体列表 API
		api.GET("/fonts", func(c *gin.Context) {
			fontDir := "static/ttf"
			files, err := os.ReadDir(fontDir)
			if err != nil {
				c.JSON(500, gin.H{"error": "字体目录读取失败"})
				return
			}
			var fonts []string
			for _, f := range files {
				if !f.IsDir() && (strings.HasSuffix(f.Name(), ".ttf") || strings.HasSuffix(f.Name(), ".otf")) {
					fonts = append(fonts, f.Name())
				}
			}
			c.JSON(200, fonts)
		})

		// Postman 相关 API
		// 保存请求历史
		api.POST("/postman/history", func(c *gin.Context) {
			var historyItem tools.RequestHistory
			if err := c.BindJSON(&historyItem); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "无效的请求数据: " + err.Error(),
				})
				return
			}

			// 使用 IP 地址作为用户ID（简单方案）
			userID := c.ClientIP()

			pm := tools.GetPostmanManager()
			pm.AddHistoryItem(userID, historyItem)

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "历史记录保存成功",
			})
		})

		// 发送请求（服务端代理：浏览器直发会受 CORS 限制，统一经后端转发，
		// 失败时把可读错误返回前端展示，不静默）
		api.POST("/postman/send", func(c *gin.Context) {
			var req struct {
				tools.HTTPRequest
				EnvID string `json:"envId"`
			}
			if err := c.BindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "无效的请求数据: " + err.Error(),
				})
				return
			}
			if req.Timeout <= 0 || req.Timeout > 30 {
				req.Timeout = 15
			}
			pm := tools.GetPostmanManager()
			result, err := pm.SendRequest(c.ClientIP(), req.HTTPRequest, req.EnvID)
			if err != nil {
				c.JSON(http.StatusOK, gin.H{
					"success": false,
					"error":   err.Error(),
				})
				return
			}
			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data":    result,
			})
		})

		// 获取环境列表
		api.GET("/postman/environments", func(c *gin.Context) {
			pm := tools.GetPostmanManager()
			environments := pm.GetEnvironments()

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data":    environments,
			})
		})

		// 创建环境
		api.POST("/postman/environments", func(c *gin.Context) {
			var req struct {
				Name string `json:"name"`
			}
			if err := c.BindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "无效的请求数据: " + err.Error(),
				})
				return
			}

			pm := tools.GetPostmanManager()
			env := pm.CreateEnvironment(req.Name)

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data":    env,
			})
		})

		// 更新环境
		api.PUT("/postman/environments/:id", func(c *gin.Context) {
			envID := c.Param("id")
			var req struct {
				Name      string                      `json:"name"`
				Variables []tools.EnvironmentVariable `json:"variables"`
			}
			if err := c.BindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "无效的请求数据: " + err.Error(),
				})
				return
			}

			pm := tools.GetPostmanManager()
			err := pm.UpdateEnvironment(envID, req.Name, req.Variables)
			if err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   err.Error(),
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "环境更新成功",
			})
		})

		// 删除环境
		api.DELETE("/postman/environments/:id", func(c *gin.Context) {
			envID := c.Param("id")

			pm := tools.GetPostmanManager()
			err := pm.DeleteEnvironment(envID)
			if err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   err.Error(),
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "环境删除成功",
			})
		})

		// 获取请求历史
		api.GET("/postman/history", func(c *gin.Context) {
			// 使用 IP 地址作为用户ID
			userID := c.ClientIP()

			pm := tools.GetPostmanManager()
			history := pm.GetHistory(userID)

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data":    history,
			})
		})

		// 清空请求历史
		api.DELETE("/postman/history", func(c *gin.Context) {
			// 使用 IP 地址作为用户ID
			userID := c.ClientIP()

			pm := tools.GetPostmanManager()
			pm.ClearHistory(userID)

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "历史记录已清空",
			})
		})

		// 导入 curl 命令
		api.POST("/postman/import-curl", func(c *gin.Context) {
			var req struct {
				CurlCommand string `json:"curlCommand"`
			}
			if err := c.BindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "无效的请求数据: " + err.Error(),
				})
				return
			}

			// 解析 curl 命令
			parser := &tools.CurlParser{}
			httpRequest, err := parser.ParseCurl(req.CurlCommand)
			if err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "解析 curl 命令失败: " + err.Error(),
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data":    httpRequest,
				"message": "curl 命令解析成功",
			})
		})

		// 验证 curl 命令
		api.POST("/postman/validate-curl", func(c *gin.Context) {
			var req struct {
				CurlCommand string `json:"curlCommand"`
			}
			if err := c.BindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "无效的请求数据: " + err.Error(),
				})
				return
			}

			// 验证 curl 命令
			parser := &tools.CurlParser{}
			err := parser.ValidateCurl(req.CurlCommand)
			if err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "无效的 curl 命令: " + err.Error(),
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "curl 命令格式正确",
			})
		})

		// 新增网络工具API
		api.GET("/domain-check", tools.HandleDomainCheckAPI)
		api.GET("/ip-lookup", tools.HandleIPLookupAPI)
		api.GET("/my-ip", tools.HandleMyIPAPI)
		api.GET("/port-scan", tools.HandlePortScanAPI)
		api.GET("/ping", tools.HandlePingAPI)
		api.GET("/speed-test/download", tools.HandleSpeedTestDownload)
		api.HEAD("/speed-test/download", tools.HandleSpeedTestDownload) // 延迟测试用 HEAD，零流量
		api.POST("/speed-test/upload", tools.HandleSpeedTestUpload)
		api.GET("/dns-lookup", tools.HandleDNSLookupAPI)
		api.GET("/ssl-check", tools.HandleSSLCheckAPI)

		// 加密解密类API
		api.POST("/md5", tools.HandleMD5API)
		api.POST("/sha1", tools.HandleSHA1API)
		api.POST("/sha256", tools.HandleSHA256API)
		api.POST("/aes", tools.HandleAESAPI)
		api.POST("/des", tools.HandleDESAPI)
		api.POST("/rsa", tools.HandleRSAAPI)

		// 图片格式转换API
		api.POST("/img-convert", tools.HandleImgConvertAPI)
		api.POST("/img-compress", tools.HandleImgCompressAPI)

		// 图片相关API
		api.POST("/img-resize", tools.HandleImgResizeAPI)
		api.POST("/img2base64", tools.HandleImg2Base64API)
		api.POST("/base642img", tools.HandleBase642ImgAPI)
	}

	// 测试应用API路由
	api.GET("/my-test-app", tools.HandleTestAppAPI)

	// 工具路由
	toolsGroup := router.Group("/tools")
	{
		// 搜索页（与根路由 /search 同 handler，不复制搜索逻辑）：
		// 挂载层把 /tool-web/search 改写为 /tools/search；此前组内无
		// 此路由，请求落到 /tools/:tool，handleToolPage 以未知 slug
		// 返回 404「工具不存在」。gin 路由树按静态段优先于参数段
		// 匹配，故本注册优先于 /tools/:tool，与两处注册的文本顺序无关。
		toolsGroup.GET("/search", handleSearch)
		toolsGroup.HEAD("/search", headNoBody(handleSearch))

		docToPDFConverter := &tools.DocToPDFConverter{}
		toolsGroup.POST("/doc-to-pdf", docToPDFConverter.HandleDocToPDF)

		// 短链接生成器
		toolsGroup.POST("/shorturl", tools.ShortURLHandler)
		toolsGroup.GET("/shorturl/:shorturl", tools.RedirectHandler)
	}

	// 监听地址可用环境变量 TOOLWEB_ADDR 覆盖（默认 :8080，与既有部署一致）；
	// Handler 外层包了 /tool-web 挂载映射，/tools 原路径不受影响。
	listenAddr := os.Getenv("TOOLWEB_ADDR")
	if listenAddr == "" {
		listenAddr = ":8080"
	}
	srv := &http.Server{
		Addr:    listenAddr,
		Handler: withToolWebMount(router),
	}

	// 创建一个通道来接收操作系统的信号
	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)

	// 在一个新的goroutine中启动服务器
	go func() {
		accessLogger.Printf("HTTP服务器启动在 %s", listenAddr)
		if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			errorLogger.Printf("HTTP服务器错误: %v", err)
			quit <- syscall.SIGTERM
		}
	}()

	// 等待中断信号
	<-quit
	accessLogger.Println("正在关闭服务器...")

	// 设置5秒的超时时间来优雅地关闭服务器
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	if err := srv.Shutdown(ctx); err != nil {
		errorLogger.Printf("服务器强制关闭: %v", err)
	}

	accessLogger.Println("服务器已关闭")
}

func safeLoginRedirect(next string) string {
	if next == "" {
		return "/ebook/index"
	}
	if !strings.HasPrefix(next, "/") || strings.HasPrefix(next, "//") {
		return "/ebook/index"
	}
	return next
}

// sortMapKeys 递归地对 map 的键进行排序
func sortMapKeys(data interface{}) interface{} {
	switch v := data.(type) {
	case map[interface{}]interface{}:
		// 创建有序的 map
		sortedMap := make(map[interface{}]interface{})
		keys := make([]string, 0, len(v))
		keyMap := make(map[string]interface{})

		// 收集所有键
		for k := range v {
			keyStr := fmt.Sprintf("%v", k)
			keys = append(keys, keyStr)
			keyMap[keyStr] = k
		}

		// 对键进行排序
		sort.Strings(keys)

		// 按排序后的顺序重新构建 map
		for _, keyStr := range keys {
			key := keyMap[keyStr]
			sortedMap[key] = sortMapKeys(v[key])
		}
		return sortedMap

	case []interface{}:
		// 递归处理数组中的每个元素
		for i := range v {
			v[i] = sortMapKeys(v[i])
		}
		return v

	default:
		return v
	}
}
