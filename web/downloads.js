(async () => {
    const anchor = document.querySelector('#details-panel .summary-box, main article:first-of-type p');
    if (!anchor || document.getElementById('deb-downloads')) return;
    const styles = document.createElement('link');
    styles.rel = 'stylesheet';
    styles.href = '/web/downloads.css?v=1';
    document.head.append(styles);
    const labels = new Map([
        ['iphoneos-arm64', 'Rootless · 无根'],
        ['iphoneos-arm64e', 'RootHide · 隐根'],
        ['iphoneos-arm', 'Rootful · 有根']
    ]);
    const group = id => id.replace(/\.(rootless|roothide|rootful)$/, '');
    const aliases = {'im.mjh.danmutool':'danmutool','org.coolstar.sileo':'im.mjh.sileo'};
    const stem = group(location.pathname.split('/').pop().replace(/(?:\.\d+\.\d+\.\d+-identity2)?\.html$/, ''));
    const id = aliases[stem] || stem;
    const el = (tag, cls, text) => {
        const node = document.createElement(tag);
        node.className = cls;
        if (text) node.textContent = text;
        return node;
    };
    const box = el('section', 'deb-box');
    box.id = 'deb-downloads';
    box.setAttribute('aria-label', 'DEB 下载');
    const source = new URL('/', location.origin).href;

    // Debian versions: compare epoch, upstream version, then revision, including ~ and numeric runs.
    function comparePart(a,b) {
        const rank = c => c === '~' ? -1 : !c || /[0-9]/.test(c) ? 0 :
            c.charCodeAt(0) + (/[a-z]/i.test(c) ? 0 : 256);
        while (a || b) {
            if (/^\D/.test(a) || /^\D/.test(b)) {
                const d = rank(a[0]) - rank(b[0]);
                if (d) return d;
                a = a.slice(1); b = b.slice(1);
            } else {
                const x = a.match(/^\d*/)[0], y = b.match(/^\d*/)[0];
                const m = x.replace(/^0+/,''), n = y.replace(/^0+/,'');
                if (m !== n) return m.length - n.length || (m > n ? 1 : -1);
                a = a.slice(x.length); b = b.slice(y.length);
            }
        }
        return 0;
    }
    function parts(v) {
        const epoch = v.match(/^(\d+):/);
        const rest = epoch ? v.slice(epoch[0].length) : v;
        const i = rest.lastIndexOf('-');
        return [epoch ? Number(epoch[1]) : 0, i < 0 ? rest : rest.slice(0,i), i < 0 ? '0' : rest.slice(i+1)];
    }
    function newest(a,b) {
        const x = parts(a.Version), y = parts(b.Version);
        return y[0]-x[0] || comparePart(y[1],x[1]) || comparePart(y[2],x[2]);
    }
    function copyButton(text, value) {
        const button = el('button','deb-link',text);
        button.type = 'button';
        button.onclick = async () => {
            try {
                await navigator.clipboard.writeText(value);
                button.textContent = '已复制';
                setTimeout(() => button.textContent = text, 1600);
            } catch { window.prompt('请复制以下地址',value); }
        };
        return button;
    }
    function row(p) {
        const item = el('div','deb-row');
        const info = el('div','deb-info');
        const size = +p.Size / 1024;
        info.append(el('strong','',labels.get(p.Architecture)),el('span','',
            'v'+p.Version+' · '+(size >= 1024 ? (size/1024).toFixed(1)+' MB' : Math.ceil(size)+' KB')));
        const link = el('a','deb-file','下载 DEB');
        link.href = p.url;
        link.download = '';
        link.setAttribute('aria-label', labels.get(p.Architecture)+' '+p.Version+' 下载 DEB');
        const copy = copyButton('复制链接',p.url);
        copy.setAttribute('aria-label','复制 '+labels.get(p.Architecture)+' '+p.Version+' 下载链接');
        item.append(info,link,copy);
        return item;
    }
    async function load() {
        const res = await fetch('/Packages',{cache:'no-cache'});
        if (!res.ok) throw Error('Index unavailable');
        const packages = (await res.text()).split(/\r?\n\r?\n/).map(block =>
            Object.fromEntries(Array.from(block.matchAll(/^([\w-]+): (.+)$/gm), m => [m[1],m[2].trim()])));
        const versions = new Map();
        for (const p of packages) {
            if (!p.Package || group(p.Package) !== id || !labels.has(p.Architecture) ||
                !p.Version || !(+p.Size>0) || !p.Filename) continue;
            const file = new URL(p.Filename,source);
            if (file.origin !== location.origin || !/^\/pkg\/.+\.deb$/i.test(file.pathname)) continue;
            p.url = file.href;
            const key = p.Architecture+'@'+p.Version;
            if (!versions.has(key)) versions.set(key,p);
        }
        const sorted = [...versions.values()].sort(newest);
        if (!sorted.length) throw Error('No matching packages');
        box.replaceChildren(el('strong','deb-title','按越狱环境下载'));
        const latest = [];
        for (const arch of labels.keys()) {
            const current = sorted.find(p => p.Architecture===arch);
            if (current) { latest.push(current); box.append(row(current)); }
        }
        const older = sorted.filter(p => !latest.includes(p));
        if (older.length) {
            const history = el('details','deb-history');
            history.append(el('summary','','历史版本（'+older.length+'）'),...older.map(row));
            box.append(history);
        }
        const help = el('details','deb-help');
        help.append(el('summary','','安装说明'),el('p','','按设备的越狱环境选择安装包。下载后，在文件中将 DEB 分享给支持安装的软件包管理器，按提示检查依赖并完成安装。DEB 不能作为 IPA 签名安装。'));
        const tools = el('div','deb-tools');
        const open = el('a','deb-link','在 Sileo 中打开');
        open.href = 'sileo://package/'+(sorted.find(p=>p.Package===location.pathname.split('/').pop().replace(/\.html$/,'')) || latest[0]).Package;
        tools.append(open,copyButton('复制源地址',source));
        box.append(help,tools);
    }
    async function render() {
        try { await load(); }
        catch {
            const retry = el('button','deb-link','重新加载');
            retry.type='button'; retry.onclick=render;
            box.replaceChildren(el('span','','暂时无法获取安装包。'),retry);
        }
        anchor.after(box);
    }
    await render();
})();
