#!/usr/bin/env python3
"""組合單檔網頁：python3 web/build.py  →  web/dist/index.html，並複製到 APK 的 app/src/main/assets/"""
import os, shutil, json
here = os.path.dirname(os.path.abspath(__file__))
root = os.path.join(here, '..')
ver = os.environ.get('VER') or open(os.path.join(root, 'VERSION')).read().strip()
cfg = json.load(open(os.path.join(root, 'app.json'), encoding='utf-8'))
R = lambda *p: open(os.path.join(here, *p), encoding='utf-8').read()
order = ['a_core', 'b_cal', 'b2_lunar', 'c_shift', 'd_alarm', 'e_todo', 'f_plan', 'g_prog', 'h_update', 'i_guide', 'j_native', 'k_set', 'l_extra', 'm_map', 'z_boot']
gpath = os.path.join(here, 'guide', 'guide.json')
g = json.load(open(gpath, encoding='utf-8')) if os.path.exists(gpath) else {'v': '0', 'img': {}}
meta = R('guide', 'meta.json') if os.path.exists(os.path.join(here, 'guide', 'meta.json')) else '{}'
icons = json.dumps([open(os.path.join(root, 'tools', 'icons', 'i%d.svg' % k), encoding='utf-8').read().strip() for k in range(1, 6)], ensure_ascii=False)
app = '\n'.join(R('parts', n + '.js') for n in order).replace('__VER__', ver).replace('__GV__', g['v']).replace('__GMETA__', meta)
app = app.replace('__NAME__', cfg['name']).replace('__REPO__', cfg['repo']).replace('__ICONS__', icons)
assert '</script' not in app.lower()
assert "const APP_VERSION = '" + ver + "'" in app
shell = R('shell.html').strip(); assert shell.startswith('<body>')
html = ('<!DOCTYPE html>\n<html lang="zh-Hant" data-theme="light">\n<head>\n<script>' + R('ota_boot.js').replace('__VER__', ver) + '</script>\n'
  '<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover,user-scalable=no">\n'
  '<meta name="theme-color" content="#efe5d3">\n<title>' + cfg['name'] + '</title>\n<link rel="icon" href="icon-192.png">\n<link rel="manifest" href="manifest.webmanifest">\n'
  '<style>' + R('app.css') + '</style>\n<style>' + R('app2.css') + '</style>\n</head>\n' +
  shell.replace('</body>', '') + '\n<script>' + R('vendor', 'qrgen.js') + '</script>\n<script>' + app + '</script>\n</body>\n</html>\n')
dist = os.path.join(here, 'dist'); os.makedirs(dist, exist_ok=True)
assets = os.path.join(root, 'app', 'src', 'main', 'assets'); os.makedirs(assets, exist_ok=True)
man = json.dumps({'name': cfg['name'], 'short_name': cfg['name'], 'start_url': './', 'display': 'standalone', 'background_color': '#efe5d3', 'theme_color': '#efe5d3',
  'icons': [{'src': 'icon-192.png', 'sizes': '192x192', 'type': 'image/png'}, {'src': 'icon-512.png', 'sizes': '512x512', 'type': 'image/png'}]}, ensure_ascii=False)
for d in (dist, assets):
    open(os.path.join(d, 'index.html'), 'w', encoding='utf-8').write(html)
    open(os.path.join(d, 'manifest.webmanifest'), 'w', encoding='utf-8').write(man)
    os.makedirs(os.path.join(d, 'vendor'), exist_ok=True)
    for v in ['xlsx.js', 'pdf.mjs', 'pdf.worker.mjs', 'maplibre.js', 'maplibre.css']: shutil.copy(os.path.join(here, 'vendor', v), os.path.join(d, 'vendor', v))
    for n in ['icon-192.png', 'icon-512.png']:
        if os.path.exists(os.path.join(here, n)): shutil.copy(os.path.join(here, n), os.path.join(d, n))
    if os.path.exists(gpath): shutil.copy(gpath, os.path.join(d, 'guide.json'))
print('built v%s  %d bytes' % (ver, len(html)))
