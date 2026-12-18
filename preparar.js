/* Copia a biblioteca do Supabase (versão do navegador) para app/vendor.
   O mesmo app/ é usado pelo programa de PC e pelo site na Vercel. */
const fs = require('fs'), path = require('path');
const origem = path.join(__dirname, 'node_modules', '@supabase', 'supabase-js', 'dist', 'umd', 'supabase.js');
const destino = path.join(__dirname, 'app', 'vendor', 'supabase.js');
fs.mkdirSync(path.dirname(destino), {recursive: true});
fs.copyFileSync(origem, destino);
console.log('Supabase copiado para app/vendor/supabase.js');
