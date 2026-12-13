"""Prepare and validate the dedicated 237 proxy configurations.

Run from the firmware source directory with a seed path, or --check after
make defconfig. Preserve upstream radio options without its application set.
"""
from pathlib import Path
import re
import sys

VARIANT = 'dae-doona' if '--dae-doona' in sys.argv else 'nikki'
if VARIANT == 'dae-doona':
    sys.argv.remove('--dae-doona')

REQUIRED = (
    'TARGET_mediatek_filogic_DEVICE_netcore_n60-pro', 'CCACHE', 'DEVEL',
    'PACKAGE_luci-app-daed', 'PACKAGE_daed', 'PACKAGE_daed-geoip',
    'PACKAGE_daed-geosite', 'PACKAGE_kmod-mt_wifi', 'PACKAGE_kmod-conninfra',
    'PACKAGE_luci-app-mtwifi-cfg', 'KERNEL_DEBUG_INFO',
    'KERNEL_DEBUG_INFO_BTF', 'KERNEL_CGROUPS', 'KERNEL_CGROUP_BPF',
    'KERNEL_BPF_EVENTS', 'KERNEL_XDP_SOCKETS', 'BPF_TOOLCHAIN_HOST',
    'PACKAGE_kmod-sched-bpf', 'PACKAGE_kmod-xdp-sockets-diag',
    'MTK_FIRST_IF_IPAILNA', 'MTK_FIRST_IF_EEPROM_FLASH',
)
FORBIDDEN = (
    'luci-app-store', 'luci-app-quickstart', 'dockerd', 'luci-app-dockerman',
    'luci-app-openclash', 'luci-app-passwall', 'luci-app-passwall2',
    'luci-app-homeproxy', 'luci-app-nikki', 'kmod-mt7915e',
)


if VARIANT == 'dae-doona':
    REQUIRED = tuple(key.replace('daed', 'dae') for key in REQUIRED
                      if key != 'PACKAGE_luci-app-daed') + ('PACKAGE_doona', 'PACKAGE_luci-app-dae-doona')
    FORBIDDEN += ('daed', 'luci-app-daed', 'luci-app-dae')
else:
    REQUIRED = tuple(key for key in REQUIRED if not (
        'daed' in key or key.startswith(('KERNEL_', 'BPF_TOOLCHAIN_'))
        or key in ('PACKAGE_kmod-sched-bpf', 'PACKAGE_kmod-xdp-sockets-diag')
    )) + ('PACKAGE_nikki', 'PACKAGE_luci-app-nikki', 'PACKAGE_mihomo-meta',
          'PACKAGE_luci-theme-maofan', 'PACKAGE_luci-app-maofan',
          'PACKAGE_maofan-data', 'PACKAGE_maofan-stun', 'PACKAGE_nlbwmon')
    FORBIDDEN = tuple(name for name in FORBIDDEN if name != 'luci-app-nikki') + (
        'dae', 'daed', 'dae-geoip', 'dae-geosite', 'daed-geoip', 'daed-geosite',
        'luci-app-dae', 'luci-app-daed', 'doona', 'luci-app-dae-doona',
    )


def parse(text):
    values = {}
    for line in text.splitlines():
        match = re.fullmatch(r'CONFIG_([^=]+)=(.*)', line.strip())
        if match:
            values[match[1]] = match[2]
        else:
            match = re.fullmatch(r'# CONFIG_(\S+) is not set', line.strip())
            if match:
                values[match[1]] = 'n'
    return values


if sys.argv[1] == '--check':
    values = parse(Path('.config').read_text())
    errors = [f'{key} must be y' for key in REQUIRED if values.get(key) != 'y']
    errors += [f'Unexpected package: {name}' for name in FORBIDDEN
               if values.get(f'PACKAGE_{name}') in ('y', 'm')]
    if errors:
        sys.exit('\n'.join(errors))
    print(f'N60 Pro target, radio, {VARIANT} and package checks passed')
else:
    profile = Path('defconfig/mt7975-ipailna-high-power_dae.config')
    values = parse(profile.read_text())
    radio = {key: value for key, value in values.items()
             if key.startswith(('MTK_', 'CONNINFRA_', 'WARP_', 'WED_', 'first_card'))}
    if radio.get('MTK_FIRST_IF_IPAILNA') != 'y':
        sys.exit('Upstream high-power profile changed; review it before building')
    radio.update(parse(Path(sys.argv[1]).read_text()))
    if VARIANT == 'dae-doona':
        for name in ('daed', 'daed-geoip', 'daed-geosite', 'luci-app-daed', 'luci-app-dae'):
            radio[f'PACKAGE_{name}'] = 'n'
        for name in ('dae', 'dae-geoip', 'dae-geosite', 'doona', 'luci-app-dae-doona'):
            radio[f'PACKAGE_{name}'] = 'y'
    Path('.config').write_text('\n'.join(
        f'# CONFIG_{key} is not set' if value == 'n' else f'CONFIG_{key}={value}'
        for key, value in radio.items()
    ) + '\n')
