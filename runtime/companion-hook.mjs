// External tools supply only a fixed status. Never read their conversation or tool inputs.
import {homedir} from 'node:os'
import {join} from 'node:path'
import {mkdir,writeFile,rename} from 'node:fs/promises'
const [, ,source,status]=process.argv
if(!['Codex','Claude','Cursor'].includes(source)||!['think','read','write','search','shell','wait','done','error','cancel'].includes(status)){
  console.error('node companion-hook.mjs Codex|Claude|Cursor think|read|write|search|shell|wait|done|error|cancel')
  process.exitCode=1
}else{
  const dir=join(process.env.SOULMATE_HOME||join(homedir(),'.dsh','soulmate'),'hooks')
  await mkdir(dir,{recursive:true})
  const dest=join(dir,source+'.json')
  const tmp=dest+'.'+process.pid+'.tmp'
  await writeFile(tmp,JSON.stringify({status}),{mode:0o600,flag:'wx'})
  await rename(tmp,dest)
}
