// GitHub as a page: a repository, a person, an issue, the releases or the commits, read through GitHub's own
// interface. It asks only the hosts its entries declare (api.github.com and raw.githubusercontent.com).
import {defaults} from '../../../core/entrypoints.js';
import {get,sheet,picturesOf,clean} from './open-web.js';
import {PARSED,retag,uncomment,unlink} from '../../../core/plain.js';
// ---- GitHub, through its public interface: 60 questions an hour without an
// account. The owner's own token (GITHUB_TOKEN or GH_TOKEN in the environment)
// lifts that to thousands; it is sent to api.github.com and nowhere else, and only for an address the viewer typed: it may
// see private repositories, and an address that a writer chose may have been put into its head by a page it read.
let warned=false;
const day=d=>String(d||'').slice(0,10),line=(t,n=110)=>clean(String(t||'').split('\n')[0],n);
// A text of Markdown as plain words: links leave their words, the marks go.
const unmarked=body=>unlink(String(body||'').slice(0,PARSED),words=>words).replace(/[#*`>]/g,'');
// reach: the table of entry points with the owner's changes (entrypoints.js): its addresses, and where its token is read from.
async function github(u,signal,reach=defaults(),{typed=false}={}){
  const own=reach.envOf('github').map(k=>process.env[k]).find(Boolean),token=typed&&own,site=reach.link('github','site');
  const [,owner,repo,kind,...rest]=u.pathname.split('/').map(decodeURIComponent),api=async (path,accept='application/vnd.github+json')=>{
    const r=await get(reach.entry('github','api')+path,{signal,accept,max:9e6,allow:h=>reach.owns('github',h),...(token&&/^[\w.-]{20,255}$/.test(token)?{headers:{Authorization:'Bearer '+token}}:{})});
    if(r.status===403||r.status===429){if(!own&&!warned){warned=true;console.warn('GitHub: the hourly limit for readers without an account is used up. Set GITHUB_TOKEN to lift it for the addresses you type.')}throw Error('GitHub allows no more questions for now')}
    if(r.status===404)throw Error('GitHub shows nothing at this address; it may be private');
    if(r.status>=300)throw Error('GitHub answered '+r.status);
    return /raw/.test(accept)?r.text:JSON.parse(r.text);
  };
  if(!owner)return;
  if(!repo){
    const [who,repos]=await Promise.all([api('/users/'+encodeURIComponent(owner)),api('/users/'+encodeURIComponent(owner)+'/repos?sort=pushed&per_page=60')]);
    return {title:who.name||who.login,about:clean(who.bio,200),text:clean(JSON.stringify({type:who.type,publicRepositories:who.public_repos,followers:who.followers,since:who.created_at?.slice(0,4)}),600)+'\n'+repos.slice(0,30).map(r=>r.name+': '+clean(r.description,120)).join('\n'),
      links:repos.slice(0,30).map(r=>[r.name,r.html_url]),numbers:[{title:'stars by repository',unit:'stars',items:repos.filter(r=>r.stargazers_count).map(r=>[r.name,r.stargazers_count]).sort((a,b)=>b[1]-a[1]).slice(0,30)},{title:'size by repository',unit:'bytes',items:repos.map(r=>[r.name,r.size*1024]).filter(i=>i[1]).sort((a,b)=>b[1]-a[1]).slice(0,30)}].filter(d=>d.items.length>1)};
  }
  const base='/repos/'+encodeURIComponent(owner)+'/'+encodeURIComponent(repo.replace(/\.git$/,''));
  if(kind==='blob'&&rest.length>1)return {...sheet({...await get(reach.entry('github','raw')+'/'+[owner,repo,...rest].map(encodeURIComponent).join('/'),{signal,allow:h=>reach.owns('github',h)}),type:'text/plain',url:u.href}),title:rest.slice(1).join('/')};
  const quiet=p=>p.catch(()=>null);
  // One issue or pull request: what it says and how the talk went.
  if((kind==='issues'||kind==='pull')&&/^\d+$/.test(rest[0]||'')){
    const [it,talk]=await Promise.all([api(base+'/issues/'+rest[0]),quiet(api(base+'/issues/'+rest[0]+'/comments?per_page=12'))]);
    return {title:owner+'/'+repo+' #'+it.number+': '+clean(it.title,140),about:(it.pull_request?'pull request':'issue')+', '+it.state+(it.pull_request?.merged_at?', merged '+day(it.pull_request.merged_at):''),
      text:JSON.stringify({by:it.user?.login,opened:day(it.created_at),updated:day(it.updated_at),closed:day(it.closed_at)||undefined,labels:it.labels?.map(l=>l.name).slice(0,8),comments:it.comments,reactions:it.reactions?.total_count||undefined})+'\n'+clean(uncomment(String(it.body||'(no description)').slice(0,PARSED)),2400)+
        (talk?.length?'\nCOMMENTS\n'+talk.map(c=>day(c.created_at)+' '+c.user?.login+': '+clean(c.body,420)).join('\n'):''),links:[['the repository',site+'/'+owner+'/'+repo]]};
  }
  // The releases, or the commits, when just these are asked for: more of them and in more words.
  if(kind==='releases'&&!rest.length){
    const list=await api(base+'/releases?per_page=12');
    return {title:owner+'/'+repo+' releases',about:list.length?'the '+list.length+' newest releases':'no releases',text:list.map(r=>day(r.published_at)+' '+(r.name||r.tag_name)+(r.prerelease?' (pre-release)':'')+'\n'+clean(unmarked(r.body),700)).join('\n\n')||'No releases are published here.',links:[['the repository',site+'/'+owner+'/'+repo]]};
  }
  if(kind==='commits'&&rest.length<2){
    const list=await api(base+'/commits?per_page=60');
    return {title:owner+'/'+repo+' commits',about:'the last '+list.length+' commits, newest first',text:list.map(c=>day(c.commit?.author?.date)+' '+(c.author?.login||c.commit?.author?.name||'?')+': '+line(c.commit?.message,160)).join('\n'),links:[['the repository',site+'/'+owner+'/'+repo]]};
  }
  const about=await api(base);
  const [readme,languages,tree,people,commits,releases,open]=await Promise.all([quiet(api(base+'/readme','application/vnd.github.raw+json')),quiet(api(base+'/languages')),quiet(api(base+'/git/trees/'+encodeURIComponent(about.default_branch)+'?recursive=1')),quiet(api(base+'/contributors?per_page=12')),
    quiet(api(base+'/commits?per_page=100')),quiet(api(base+'/releases?per_page=6')),quiet(api(base+'/issues?state=open&sort=updated&per_page=14'))]);
  const numbers=[],lately=[],text=String(readme||'(none)').slice(0,PARSED);
  // What has been happening: the last commits, releases, and what is being discussed now.
  if(commits?.length){
    const weeks=new Map(),authors=new Map();
    for(const c of commits){
      const at=new Date(c.commit?.author?.date||0);if(!at.getTime())continue;
      const monday=new Date(Date.UTC(at.getUTCFullYear(),at.getUTCMonth(),at.getUTCDate()-(at.getUTCDay()+6)%7)).toISOString().slice(0,10);
      weeks.set(monday,(weeks.get(monday)||0)+1);const who=c.author?.login||c.commit?.author?.name||'?';authors.set(who,(authors.get(who)||0)+1);
    }
    lately.push('LAST COMMITS (newest first; '+commits.length+' read, back to '+day(commits.at(-1).commit?.author?.date)+')\n'+commits.slice(0,14).map(c=>day(c.commit?.author?.date)+' '+(c.author?.login||c.commit?.author?.name||'?')+': '+line(c.commit?.message)).join('\n'));
    const byWeek=[...weeks].sort((a,b)=>a[0]<b[0]?-1:1).slice(-20);
    if(byWeek.length>2)numbers.push({title:'commits by week (week beginning)',unit:'commits',items:byWeek});
    if(authors.size>1)numbers.push({title:'who wrote the last '+commits.length+' commits',unit:'commits',items:[...authors].sort((a,b)=>b[1]-a[1]).slice(0,12)});
  }
  if(releases?.length)lately.push('RELEASES (newest first)\n'+releases.map(r=>day(r.published_at)+' '+(r.name||r.tag_name)+(r.prerelease?' (pre-release)':'')+': '+clean(unmarked(r.body),260)).join('\n'));
  if(open?.length)lately.push('OPEN NOW, LAST TOUCHED FIRST\n'+open.map(i=>'#'+i.number+(i.pull_request?' [pull request] ':' [issue] ')+clean(i.title,110)+' (by '+i.user?.login+', '+i.comments+' comments, '+day(i.updated_at)+')').join('\n'));
  if(tree?.tree?.length){
    const root={name:about.name,children:new Map()};let files=0;
    for(const f of tree.tree){
      if(f.type!=='blob'||!f.size)continue;files++;let at=root;const parts=f.path.split('/');
      parts.forEach((p,i)=>{if(i===parts.length-1)at.children.set(p,{name:p,size:f.size});else{if(!at.children.get(p)?.children)at.children.set(p,{name:p,children:new Map()});at=at.children.get(p)}});
    }
    const pack=n=>{if(!n.children)return [n.name,n.size];let list=[...n.children.values()].map(pack);return [n.name,list]};
    numbers.push({title:'files by folder and size',unit:'bytes',items:pack(root)[1],files});
  }
  if(languages&&Object.keys(languages).length)numbers.push({title:'code by language',unit:'bytes',items:Object.entries(languages).slice(0,20)});
  if(people?.length>1)numbers.push({title:'commits by contributor',unit:'commits',items:people.filter(p=>p.login).map(p=>[p.login,p.contributions])});
  return {title:about.full_name,about:clean(about.description,300),text:JSON.stringify({stars:about.stargazers_count,forks:about.forks_count,openIssues:about.open_issues_count,language:about.language,topics:about.topics?.slice(0,12),licence:about.license?.spdx_id,created:about.created_at?.slice(0,10),lastPush:about.pushed_at?.slice(0,10)})+(lately.length?'\n'+lately.join('\n'):'')+'\nREADME\n'+unlink(retag(uncomment(text),'<'),()=>' ',true).replace(/[ \t]+/g,' ').replace(/\n\s*\n+/g,'\n').slice(0,4500),
    links:[...(about.homepage&&/^https:/.test(about.homepage)?[['homepage',about.homepage]]:[]),...(open||[]).slice(0,8).map(i=>['#'+i.number+' '+clean(i.title,60),i.html_url]).filter(l=>/^https:\/\/github\.com\//.test(l[1]||''))],numbers,
    base:site+base.slice(6)+'/blob/HEAD/',pictures:picturesOf(unlink(readme?text:'',(a,to)=>'<img alt="'+a.replace(/"/g,'')+'" src="'+to.trim().split(/[\s"]/,1)[0]+'">',true).replace(/github\.com\/([^/"]+\/[^/"]+)\/(?:blob|raw)\//g,new URL(reach.entry('github','raw')).host+'/$1/'),reach.entry('github','raw')+'/'+base.slice(7)+'/HEAD/')};
}
export {github};
// What this driver declares for the table of entry points (entrypoints.js), assembled there with all the others.
export const declares=[
  {id:'github',provider:'github',env:['GITHUB_TOKEN','GH_TOKEN'],name:'GitHub',kind:'code',purpose:'A repository, a person, an issue, the releases or the commits, when the viewer or a page names a github.com address.',
    entry:{api:'https://api.github.com',raw:'https://raw.githubusercontent.com'},links:{site:'https://github.com'},also:['github.com'],
    sends:'the names of the repository and what is asked of it; the owner\'s token, to api.github.com only',key:'GITHUB_TOKEN or GH_TOKEN in the environment'}
];
// What this driver is to its extension: its id, its kind and its calls.
export const id='github',kind='api',calls={read:github};
