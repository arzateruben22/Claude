// Lightweight private and excluded-build Club trees for the browser tests.
import { build } from 'esbuild';

export async function component(flag,env={}) {
  const {outputFiles} = await build({
    stdin:{ contents:[
      "import { createRoot } from 'react-dom/client';",
      "import './src/ui/styles.css';",
      "import { Club } from './src/ui/Club';",
      "const game = { carId:'rossini-gt',profile:{p:{achievements:[]}} };",
      "createRoot(document.querySelector('main')).render(<Club game={game}/>);",
    ].join('\n'),loader:'tsx',resolveDir:process.cwd()},
    jsx:'automatic',bundle:true,minify:true,write:false,outfile:'test.js',
    loader:{'.webp':'dataurl','.png':'dataurl','.woff2':'dataurl'},
    define:{'import.meta.env':JSON.stringify({VITE_CLUB_ROOMS:String(flag),VITE_PAYMENTS_LIVE:'false',VITE_PUBLIC_BUILD:'false',...env}),'__IOS_APP__':'false'},
  });
  const content = ext=>outputFiles.find(f=>f.path.endsWith(ext)).text;
  return '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><meta charset="utf-8">' +
    '<style>'+content('.css')+'</style><main class="panel profile" style="overflow:auto;height:100dvh"></main><script>'+
    content('.js').replaceAll('</script>','<\\/script>')+'</script>';
}
