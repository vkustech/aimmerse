// Tests keep their data in a folder of their own, never in the viewer's; what they put into "Downloads" too.
// They fetch no model: depth is off unless a test turns it on with a stand-in of its own.
// Nor do they ask anybody outside this computer (shut.js).
import './shut.js';
import fs from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
if(!process.env.AIMMERSE_HOME){
  const dir=fs.mkdtempSync(join(tmpdir(),'aimmerse-test-'));
  process.env.AIMMERSE_HOME=dir;
  process.on('exit',()=>fs.rmSync(dir,{recursive:true,force:true}));
}
if(!process.env.AIMMERSE_DOWNLOADS){
  const dir=fs.mkdtempSync(join(tmpdir(),'aimmerse-downloads-'));
  process.env.AIMMERSE_DOWNLOADS=dir;
  process.on('exit',()=>fs.rmSync(dir,{recursive:true,force:true}));
}
process.env.AIMMERSE_DEPTH??='off';
