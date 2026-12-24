// What a test opens is closed when its file is done, also when an assertion fails before the test comes to close it: a
// channel's timers, a server or a writer's process left open would keep the run from ever ending. Tests take these from
// here instead of from the product; closing one early, as most do, is still right. Anything else goes through closing().
import './home.js';
import {after} from 'node:test';
import {channel as makeChannel} from '../../main/js/core/channel.js';
import {start as startServer} from '../../main/js/core/server.js';
import {configure} from '../../main/js/core/entrypoints.js';
import {gallery as makeGallery} from '../../main/js/extensions/pictures/index.js';
import {codex as realCodex} from '../../main/js/extensions/writers/index.js';
const opened=new Set();
// The table of entry points as it is when the owner's configuration names a contact.
export const reachable=(contact='tests@example.org')=>configure(undefined,undefined,{contact});
export const closing=thing=>{opened.add(thing);return thing};
after(async()=>{for(const one of [...opened].reverse())try{await one.closeAllConnections?.();await one.close?.()}catch{}});
export const channel=(...a)=>closing(makeChannel(...a)),gallery=(...a)=>closing(makeGallery(...a)),start=async(...a)=>closing(await startServer(...a));
export const codex={...realCodex,models:(...a)=>closing(realCodex.models(...a))};
