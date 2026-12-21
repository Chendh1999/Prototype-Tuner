const fs = require('node:fs');
const path = require('node:path');
const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8');
const template = read('template.html');
const marker = '/* INLINE_CORE */';
if (template.split(marker).length !== 2) throw Error('模板必须包含一个核心代码占位符');
const html = template.replace(marker, () => read('core.js'));
const output = '../原型微调台.html';
if (process.argv.includes('--check')) {
  if (html !== read(output)) throw Error('单文件工具与源码不同步，请运行 npm run build');
} else {
  fs.writeFileSync(path.join(__dirname, output), html);
}
