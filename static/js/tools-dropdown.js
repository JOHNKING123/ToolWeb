document.addEventListener('DOMContentLoaded', function () {
    var dropdown = document.querySelector('.tools-dropdown');
    if (!dropdown) return;
    var btn = dropdown.querySelector('.tools-dropdown-btn');
    var content = dropdown.querySelector('.tools-dropdown-content');
    var searchInput = dropdown.querySelector('.tools-dropdown-search-input');
    var status = dropdown.querySelector('.tools-dropdown-status');
    var list = dropdown.querySelector('.tools-dropdown-list');
    var empty = dropdown.querySelector('.tools-dropdown-empty');
    if (!btn || !content || !searchInput || !status || !list || !empty) return;

    var loaded = false;
    var loadPromise = null;
    var entries = [];

    function isOpen() {
        return dropdown.classList.contains('active');
    }

    function setOpen(open) {
        if (open) {
            dropdown.classList.add('active');
        } else {
            dropdown.classList.remove('active');
        }
        btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    }

    function close() {
        if (isOpen()) setOpen(false);
    }

    function open() {
        setOpen(true);
        ensureLoaded();
        if (window.matchMedia && window.matchMedia('(pointer: fine)').matches) {
            searchInput.focus();
        }
    }

    function clearChildren(el) {
        while (el.firstChild) {
            el.removeChild(el.firstChild);
        }
    }

    function buildList(data) {
        clearChildren(list);
        entries = [];
        var categories = (data && data.categories) || [];
        categories.forEach(function (cat) {
            var group = document.createElement('div');
            group.className = 'category-group';

            var header = document.createElement('div');
            header.className = 'category-header';
            var catIcon = document.createElement('i');
            catIcon.className = 'material-icons';
            catIcon.textContent = cat.icon || '';
            var catName = document.createElement('span');
            catName.textContent = cat.name || '';
            header.appendChild(catIcon);
            header.appendChild(catName);
            group.appendChild(header);

            var toolsWrap = document.createElement('div');
            toolsWrap.className = 'category-tools';
            (cat.tools || []).forEach(function (tool) {
                var item = document.createElement('a');
                item.className = 'tool-item';
                item.setAttribute('href', tool.path || '');

                var icon = document.createElement('i');
                icon.className = 'material-icons';
                icon.textContent = tool.icon || '';
                item.appendChild(icon);

                var info = document.createElement('div');
                info.className = 'tool-info';
                var name = document.createElement('span');
                name.className = 'tool-name';
                name.textContent = tool.name || '';
                var desc = document.createElement('span');
                desc.className = 'tool-desc';
                desc.textContent = tool.description || '';
                info.appendChild(name);
                info.appendChild(desc);
                item.appendChild(info);

                if (tool.new) {
                    var badge = document.createElement('span');
                    badge.className = 'badge badge-new';
                    badge.textContent = '新';
                    item.appendChild(badge);
                }

                toolsWrap.appendChild(item);
                entries.push({
                    el: item,
                    group: group,
                    haystack: ((tool.name || '') + ' ' + (tool.description || '') + ' ' + (cat.name || '')).toLowerCase()
                });
            });
            group.appendChild(toolsWrap);
            list.appendChild(group);
        });
    }

    function applyFilter() {
        if (!loaded) return;
        var term = searchInput.value.trim().toLowerCase();
        var visibleCount = 0;
        var groupVisible = {};
        entries.forEach(function (entry, idx) {
            var match = !term || entry.haystack.indexOf(term) !== -1;
            entry.el.hidden = !match;
            if (match) {
                visibleCount++;
                groupVisible[idx] = true;
            }
        });
        var seenGroups = [];
        entries.forEach(function (entry) {
            if (seenGroups.indexOf(entry.group) === -1) seenGroups.push(entry.group);
        });
        seenGroups.forEach(function (group) {
            var anyVisible = entries.some(function (entry) {
                return entry.group === group && !entry.el.hidden;
            });
            group.hidden = !anyVisible;
        });
        empty.hidden = visibleCount !== 0;
    }

    function showFailure() {
        clearChildren(status);
        status.hidden = false;
        var text = document.createElement('span');
        text.textContent = '加载失败';
        status.appendChild(text);
        var retry = document.createElement('button');
        retry.className = 'tools-dropdown-retry';
        retry.setAttribute('type', 'button');
        retry.textContent = '重试';
        retry.addEventListener('click', function (e) {
            e.stopPropagation();
            ensureLoaded();
        });
        status.appendChild(retry);
    }

    function ensureLoaded() {
        if (loaded) return;
        if (loadPromise) return;
        status.hidden = false;
        status.textContent = '加载中…';
        loadPromise = fetch('/tools/api/tools-nav')
            .then(function (res) {
                if (!res.ok) throw new Error('tools-nav request failed');
                return res.json();
            })
            .then(function (data) {
                buildList(data);
                loaded = true;
                loadPromise = null;
                status.hidden = true;
                applyFilter();
            })
            .catch(function () {
                loadPromise = null;
                showFailure();
            });
    }

    btn.addEventListener('click', function (e) {
        e.stopPropagation();
        if (isOpen()) {
            close();
        } else {
            open();
        }
    });

    searchInput.addEventListener('input', applyFilter);

    document.addEventListener('click', function (e) {
        if (isOpen() && !dropdown.contains(e.target)) {
            close();
        }
    });

    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && isOpen()) {
            close();
            btn.focus();
        }
    });
});
