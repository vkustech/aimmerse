// Stand-ins for what the computer brings, made so that they are the same on every system.
import fs from 'node:fs';
import {basename,dirname,relative} from 'node:path';
// A program on the PATH that runs a script of Node.js; file: the name it is started by, without an ending. On Windows it is
// what npm puts there, a .cmd file that names the script, so these tests go the way an installed Codex goes.
export function program(file,script){
  if(process.platform==='win32')fs.writeFileSync(file+'.cmd','@ECHO off\r\nSETLOCAL\r\nSET dp0=%~dp0\r\n"'+process.execPath+'"  "%dp0%\\'+relative(dirname(file),script)+'" %*\r\n');
  else fs.writeFileSync(file,'#!/bin/sh\nexec "'+process.execPath+'" "'+script+'"\n',{mode:0o755});
  return file;
}
// Whether this account may make links: on Windows most may not.
export const links=dir=>{const at=dir+'/link-'+basename(import.meta.filename);try{fs.symlinkSync(import.meta.filename,at);fs.rmSync(at);return true}catch{return false}};
