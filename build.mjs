import {build} from "esbuild"
import {cp} from "node:fs/promises"
await cp("public","dist",{recursive:true})
await build({entryPoints:["app/main.tsx"],bundle:true,minify:true,outdir:"dist",external:["./landscape.svg"]})
