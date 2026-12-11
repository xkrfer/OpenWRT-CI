'use strict';
'require view';
'require rpc';
'require poll';
'require ui';
'require fs';

var getService = rpc.declare({
    object: 'service', method: 'list', params: ['name'], expect: {'': {}}
});
var initAction = rpc.declare({
    object: 'rc', method: 'init', params: ['name', 'action']
});
var getBoot = rpc.declare({
    object: 'uci', method: 'get', params: ['config', 'section', 'option'], expect: {'': {}}
});
var getLan = rpc.declare({
    object: 'network.interface.lan', method: 'status', expect: {'': {}}
});

// Setboot helper keeps UCI writes inside a root helper. The LuCI session is not
// granted broad UCI commit access, so calling uci/commit over RPC fails with
// "Access denied" even for an administrator.
var SETBOOT = '/usr/libexec/dae-doona-setboot';
var LOGHELPER = '/usr/libexec/dae-doona-log';

return view.extend({
    load: function() {
        return Promise.all([
            getBoot('dae', 'config', 'enabled'),
            L.resolveDefault(getLan(), {})
        ]);
    },

    refreshStatus: function() {
        return getService('dae').then(L.bind(function(data) {
            var instances = (data.dae || {}).instances || {};
            var running = Object.keys(instances).some(function(key) { return instances[key].running; });
            this.status.textContent = running ? '运行中' : '已停止';
            this.openButton.disabled = !running;
        }, this));
    },

    handleAction: function(action) {
        // rc/init replies with an empty result on success, so only the promise
        // rejection signals a failure.
        return initAction('dae', action).then(L.bind(function() {
            return Promise.all([this.refreshStatus(), this.refreshLogs()]);
        }, this)).catch(function(error) {
            ui.addNotification(null, E('p', '操作失败：' + (error.message || error)), 'error');
        });
    },

    refreshLogs: function() {
        return fs.exec(LOGHELPER, []).then(L.bind(function(result) {
            if (result.code !== 0)
                throw new Error((result.stderr || '').trim() || '日志读取失败');
            var out = (result.stdout || '').replace(/\s+$/, '');
            this.logs.value = out || '暂无 dae 日志。请启动服务后刷新。';
            this.logs.scrollTop = this.logs.scrollHeight;
        }, this)).catch(function(error) {
            ui.addNotification(null, E('p', error.message), 'error');
        });
    },

    saveBoot: function() {
        var enabled = this.boot.checked ? '1' : '0';
        return fs.exec(SETBOOT, [enabled]).then(function(result) {
            if (result.code !== 0)
                throw new Error((result.stderr || '').trim() || '保存开机设置失败');
            ui.addNotification(null, E('p', '已保存开机启动设置，不改变当前运行状态。'), 'info');
        }).catch(function(error) {
            ui.addNotification(null, E('p', error.message), 'error');
        });
    },

    showToken: function() {
        return fs.read('/etc/dae/api.dae').then(function(text) {
            var match = /^\s*secret:\s*['"]([^'"]+)['"]/m.exec(text);
            if (!match) throw new Error('未找到 token，请检查 /etc/dae/api.dae');
            ui.showModal('doona 登录 token', [
                E('p', '复制此 token 到 doona 登录页，不会自动写入 URL。'),
                E('input', {type: 'text', readonly: true, value: match[1], style: 'width:100%'}),
                E('div', {class: 'right'}, E('button', {class: 'btn', click: ui.hideModal}, '关闭'))
            ]);
        }).catch(function(error) {
            ui.addNotification(null, E('p', '请先启动 dae，首次启动才生成 token。' + error.message), 'error');
        });
    },

    render: function(data) {
        // hasViewPermission() returns null before the view specification is
        // applied; only an explicit false should disable the controls.
        var readonly = (L.hasViewPermission() === false);
        var addresses = data[1]['ipv4-address'] || [];
        var host = addresses.length ? addresses[0].address : window.location.hostname;
        var url = 'http://' + host + ':9527/ui/';
        this.status = E('strong', {}, '读取中…');
        this.logs = E('textarea', {
            readonly: true, rows: 18, wrap: 'off',
            style: 'width:100%;font-family:monospace', 'aria-label': 'dae 运行日志'
        });
        this.logs.value = '点击“刷新日志”查看最近 200 行。';
        this.boot = E('input', {type: 'checkbox', disabled: readonly || null});
        this.boot.checked = /^(1|on|true|yes|enabled)$/.test(data[0].value || '0');
        this.openButton = E('button', {
            class: 'btn cbi-button-action', disabled: true,
            click: function() { window.open(url, '_blank', 'noopener,noreferrer'); }
        }, '打开 doona');
        var controls = ['start', 'stop', 'restart'].map(function(action, index) {
            return E('button', {
                class: 'btn cbi-button-action', disabled: readonly || null,
                click: ui.createHandlerFn(this, 'handleAction', action)
            }, ['启动', '停止', '重启'][index]);
        }, this);
        poll.add(L.bind(this.refreshStatus, this), 5);
        return E('div', {}, [
            E('h2', {}, 'dae + doona'),
            E('p', {}, '默认不启动。启动/停止控制当前运行状态；开机启动开关只影响下次开机。'),
            E('p', {}, ['运行状态：', this.status]),
            E('div', {class: 'cbi-section'}, [
                E('div', {style: 'display:flex;flex-wrap:wrap;gap:8px;align-items:center'}, controls)
            ]),
            E('div', {class: 'cbi-section'}, [
                E('div', {style: 'display:flex;flex-wrap:wrap;gap:8px;align-items:center'}, [
                    E('label', {}, [this.boot, ' 开机启动']),
                    E('button', {class: 'btn cbi-button-save', disabled: readonly || null,
                        click: ui.createHandlerFn(this, 'saveBoot')}, '保存开机设置')
                ])
            ]),
            E('div', {class: 'cbi-section'}, [
                E('div', {style: 'display:flex;flex-wrap:wrap;gap:8px;align-items:center'}, [
                    this.openButton,
                    E('button', {class: 'btn',
                        click: ui.createHandlerFn(this, 'showToken')}, '查看登录 token')
                ]),
                E('p', {}, '节点、订阅、DNS 和分流规则在 doona 中配置。停止 dae 后，doona 也不可访问。'),
                E('p', {}, '面板默认端口为 9527；若手动修改 API 监听地址或端口，请使用修改后的地址。')
            ]),
            E('div', {class: 'cbi-section'}, [
                E('h3', {}, '运行日志'),
                E('p', {}, '显示系统日志中最近 200 行 dae 记录。日志保存在内存中，重启后不保留。'),
                E('button', {class: 'btn', click: ui.createHandlerFn(this, 'refreshLogs')}, '刷新日志'),
                this.logs
            ])
        ]);
    },

    handleSaveApply: null,
    handleSave: null,
    handleReset: null
});
