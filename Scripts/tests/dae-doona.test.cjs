const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {execFileSync} = require('node:child_process');
const {test} = require('node:test');
const path = require('node:path');
const root = path.resolve(__dirname, '../dae-doona');

test('boot defaults to stopped, opt-in boots, manual start is independent', () => {
    const script = `
        . "$1"
        config_load() { :; }
        config_get_bool() { enabled="$preference"; }
        start() { echo started; }
        preference=0
        boot
        preference=1
        boot
        preference=0
        start
    `;
    assert.equal(execFileSync('sh', ['-c', script, 'test', path.join(root, 'dae.init')], {encoding: 'utf8'}),
        'started\nstarted\n');
    assert.match(readFileSync(path.join(root, 'dae.config'), 'utf8'), /option enabled '0'/);
});

function fixture() {
    const calls = [], notices = [];
    let running = false;
    const rpc = {declare: spec => async (...args) => {
        calls.push([spec.object, spec.method, ...args]);
        if (spec.object === 'service') return {dae: {instances: {main: {running}}}};
        if (spec.method === 'get') return {value: '0'};
        if (spec.object === 'network.interface.lan') return {'ipv4-address': [{address: '192.168.1.1'}]};
        if (spec.object === 'rc' && args[1] !== 'enable') running = args[1] !== 'stop';
        return 0;
    }};
    const E = (tag, attrs, children) => ({tag, ...attrs, children, scrollHeight: 100});
    const ui = {
        createHandlerFn: (self, name, ...args) => () => self[name](...args),
        addNotification: (...args) => notices.push(args), showModal() {}, hideModal() {}
    };
    const fs = {exec: async (...args) => {
        calls.push(['exec', ...args]);
        return {code: 0, stdout: 'dae[123]: example log\n'};
    }};
    const source = readFileSync(path.join(root, 'luci/www/luci-static/resources/view/dae-doona/control.js'), 'utf8');
    const page = new Function('view', 'rpc', 'poll', 'ui', 'fs', 'L', 'E', 'window', source)(
        {extend: x => x}, rpc, {add() {}}, ui, fs,
        {hasViewPermission: () => true, bind: (fn, self) => fn.bind(self), resolveDefault: (p, d) => p.catch(() => d)},
        E, {location: {hostname: 'router.lan'}, open() {}}
    );
    return {page, calls, notices};
}

test('LuCI controls current state without changing boot preference', async () => {
    const {page, calls} = fixture();
    page.render(await page.load());
    await page.refreshStatus();
    assert.equal(page.status.textContent, '已停止');
    assert.equal(page.openButton.disabled, true);
    await page.handleAction('start');
    assert.equal(page.status.textContent, '运行中');
    assert.equal(page.openButton.disabled, false);
    assert.equal(page.logs.value, 'dae[123]: example log\n');
    await page.handleAction('stop');
    assert.equal(page.status.textContent, '已停止');
    assert.ok(!calls.some(call => call[0] === 'uci' && call[1] === 'set'));
});

test('saving boot preference persists UCI without starting the service', async () => {
    const {page, calls} = fixture();
    page.render(await page.load());
    page.boot.checked = true;
    await page.saveBoot();
    assert.ok(calls.some(call => call[0] === 'uci' && call[1] === 'set' && call[4].enabled === '1'));
    assert.ok(calls.some(call => call[0] === 'uci' && call[1] === 'commit'));
    assert.ok(!calls.some(call => call[0] === 'rc' && ['start', 'restart'].includes(call[3])));
});

test('log helper filters unrelated services and limits to 200 lines', () => {
    // Substitute only the system log source so the real filter/limit can run on macOS.
    const helper = readFileSync(path.join(root, 'dae-doona-log'), 'utf8')
        .replace('/sbin/logread -e', 'grep -E');
    const input = Array.from({length: 230}, (_, i) => `daemon.info dae[123]: line ${i}`).join('\n') +
        '\ndaemon.info dnsmasq[456]: unrelated\n';
    const output = execFileSync('sh', ['-c', helper], {input, encoding: 'utf8'}).trim().split('\n');
    assert.equal(output.length, 200);
    assert.ok(output[0].endsWith('line 30'));
    assert.ok(output[199].endsWith('line 229'));
});
