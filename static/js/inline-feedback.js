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
    /* copyToClipboard(text)（体验打磨第 38 轮）：复制文本，返回
     * Promise<boolean> 且永不 reject、永不抛错。优先
     * navigator.clipboard.writeText；失败或不存在（非安全上下文）
     * 时回退临时 textarea＋execCommand('copy')，以其布尔返回值
     * 判定；两路皆败或 text 为空时 resolve(false)。 */
    window.copyToClipboard = function (text) {
        return new Promise(function (resolve) {
            if (text == null || text === '') { resolve(false); return; }
            var str = String(text);
            function fallback() {
                var ta = null;
                try {
                    ta = document.createElement('textarea');
                    ta.value = str;
                    ta.setAttribute('readonly', '');
                    ta.style.position = 'fixed';
                    ta.style.opacity = '0';
                    document.body.appendChild(ta);
                    ta.select();
                    resolve(document.execCommand('copy') === true);
                } catch (e) {
                    resolve(false);
                } finally {
                    if (ta && ta.parentNode) ta.parentNode.removeChild(ta);
                }
            }
            try {
                if (navigator.clipboard && navigator.clipboard.writeText) {
                    navigator.clipboard.writeText(str).then(function () { resolve(true); }, fallback);
                } else {
                    fallback();
                }
            } catch (e) {
                fallback();
            }
        });
    };
})();
