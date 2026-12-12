/* 内联提示助手（体验打磨第 36 轮）：替代浏览器弹窗提示。
 * showInlineError／showInlineNotice(id, message) 以 textContent 写入
 * 页面内 .inline-error／.inline-notice 元素并加 .show 显示；
 * hideInlineError／hideInlineNotice(id) 清空文本并移除 .show。
 * 元素不存在时静默返回，调用方无需判空。 */
(function () {
    function showInline(id, message) {
        var el = document.getElementById(id);
        if (!el) return;
        el.textContent = message == null ? '' : String(message);
        el.classList.add('show');
    }
    function hideInline(id) {
        var el = document.getElementById(id);
        if (!el) return;
        el.textContent = '';
        el.classList.remove('show');
    }
    window.showInlineError = function (id, message) { showInline(id, message); };
    window.hideInlineError = function (id) { hideInline(id); };
    window.showInlineNotice = function (id, message) { showInline(id, message); };
    window.hideInlineNotice = function (id) { hideInline(id); };
})();
