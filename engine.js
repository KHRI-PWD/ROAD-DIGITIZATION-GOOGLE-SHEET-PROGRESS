/* Road and stretch-aware scoring, revision 4. */
export const labels=['Listed roads','Segmented roads','New roads','Maintenance history','General road data'];
export const filled=v=>v!==null&&v!==undefined&&!['','-','--','n/a','na','nil','none','not applicable'].includes(String(v).trim().toLowerCase());
export const completed=v=>filled(v)||/^(na|n\s*\/\s*a|not\s+applicable)$/i.test(String(v??'').trim());
export function scoreSheet(name,rows,base,kind){
 const rr=rows.filter(r=>r.number>(kind<3?2:1)&&Object.entries(r.cells).some(([c,v])=>!(kind===1?['A','K','W','X','Y']:kind<3?['A','T','U']:kind===3?['A','B','G','N']:['A','J']).includes(c)&&filled(v)));
 let required=0,count=0;
 for(const {cells:r} of rr){let cols;
  const yes=c=>String(r[c]??'').trim().toLowerCase()==='yes';
  if(kind===0||kind===2){cols=(kind===0?'DEFHIJKLMNOPR':'EFHIJKLMNOPR').split('');if(String(r.F??'').trim().toUpperCase()==='SH')cols.push('G');if(yes('P'))cols.push('Q');if(yes('R'))cols.push('S');}
  else if(kind===1){cols='BDEFHIJLMNOPQRSU'.split('');if(String(r.F??'').trim().toUpperCase()==='SH')cols.push('G');if(yes('S'))cols.push('T');if(yes('U'))cols.push('V');}
  else cols=(kind===3?'CDEFHIJKLM':'BCDEFGHI').split('');
  required+=cols.length;count+=cols.filter(c=>completed(r[c])||(kind===3&&'HIJKLM'.includes(c)&&/^(na|n\/a|nil|none|not applicable)$/i.test(String(r[c]??'').trim()))).length;
 }
 const target=kind>=3?Math.max(base,rr.length):rr.length;
 if(kind>=3)required+=(target-rr.length)*(kind===3?10:8);
 return {name,kind,rows:rr.length,target,filled:count,required,nil:false};
}
export function progress(t){if(!t||t.missing)return 0;if(t.notApplicable)return 1;if(t.nil&&t.rows===0&&[1,2].includes(t.kind))return 1;return t.required>0?Math.min(1,Math.max(0,t.filled/t.required)):0;}
export const sectionProgress=s=>{const tabs=s.tabs.filter(t=>![2,3].includes(t.kind)&&!t.notApplicable);return tabs.length?tabs.reduce((a,t)=>a+progress(t),0)/tabs.length:0;};
const key=v=>String(v??'').trim().toLowerCase().replace(/\s+/g,' ');
const roadKey=v=>key(v).replace(/[-–—.,/()]+/g,' ').replace(/\s+/g,' ').trim();
const identity=v=>roadKey(v).replace(/\bch(?:ainage)?\b.*$/,'').replace(/([aeiou])\1+/g,'$1').trim();
// Conservative general-data aliases: ignore generic road suffixes, then allow
// one small spelling variation only when another place token agrees exactly.
const generalTokens=v=>identity(v).replace(/\b(?:road|roads|rd)\b/g,' ').trim().split(/\s+/).filter(Boolean);
function nearGeneralName(a,b){
 const x=generalTokens(a),y=generalTokens(b);
 if(!x.length||x.length!==y.length)return false;
 const different=x.map((t,i)=>t===y[i]?-1:i).filter(i=>i>=0);
 if(!different.length)return true;
 if(different.length!==1||x.length<2)return false;
 const i=different[0],u=x[i],v=y[i];
 if(Math.min(u.length,v.length)<7||Math.abs(u.length-v.length)>2)return false;
 let prev=Array.from({length:v.length+1},(_,j)=>j);
 for(let n=1;n<=u.length;n++){const next=[n];for(let j=1;j<=v.length;j++)next[j]=Math.min(next[j-1]+1,prev[j]+1,prev[j-1]+(u[n-1]!==v[j-1]));prev=next;}
 return prev[v.length]<=2;
}
const serial=v=>filled(v)&&Number.isFinite(Number(v))?String(Number(v)):key(v);
const active=(rows,header)=>rows.filter(r=>r.number>header&&Object.entries(r.cells).some(([c,v])=>c!=='A'&&filled(v)));
// Carry only shared road metadata inside an explicitly bounded stretch group.
export function segmentedRows(rows,{allowQuoteDitto=false}={}){
 let shared=null,previous=0,parentSerial='',previousStretch=0,previousEnd,prior;
 return rows.map(row=>{
  const r={...row.cells};
  // A bounded 'do' (ditto) stretch repeats the preceding road identity.
  // Do not interpret a standalone marker, a new stretch group, or a row
  // with an explicit conflicting road name or PRICE ID as a continuation.
  const ditto=v=>/^do\.?$/.test(key(v));
  if(shared&&filled(shared.B)&&filled(shared.D)&&!ditto(shared.B)&&!ditto(shared.D)&&
     !filled(r.A)&&row.number===previous+1&&Number.isInteger(previousStretch)&&previousStretch>0&&
     Number(r.I)===previousStretch+1&&filled(previousEnd)&&filled(r.M)&&
     Number.isFinite(Number(r.M))&&Number(previousEnd)===Number(r.M)&&
     ['B','D','E'].every(c=>ditto(r[c]))){
    for(const c of 'BCDE')if(ditto(r[c]))delete r[c];
  }
  // Vatakara's quote mark is a ditto only inside a verified stretch sequence.
  const sameChainage=filled(previousEnd)&&filled(r.M)&&Number.isFinite(Number(r.M))&&Number(previousEnd)===Number(r.M);
  // For this identified road only, the documented bridge separates these two
  // reaches. Keep the gap as entered; do not join or rewrite the chainages.
  const bridgeBreak=key(shared?.D)==='pwd05030304017153'&&key(prior?.J)==='other departmental bridge'&&
    previousStretch===1&&Number(previousEnd)===3500&&Number(r.M)===3840&&key(prior?.P)==='vengoli'&&
    key(r.O)==='vengoli'&&key(prior?.Q)==='4789.0'&&key(r.Q)===key(prior?.Q);
  if(allowQuoteDitto&&key(r.B)==='"'&&!filled(r.A)&&!filled(r.D)&&!filled(r.E)&&
     filled(shared?.B)&&filled(shared?.D)&&row.number===previous+1&&Number.isInteger(previousStretch)&&
     previousStretch>=1&&Number(r.I)===previousStretch+1&&Number(r.I)<=Number(shared.H)&&
     (sameChainage||bridgeBreak))delete r.B;
  const changedName=filled(r.B)&&shared&&identity(r.B)!==identity(shared.B);
  const changedAsset=filled(r.D)&&shared&&filled(shared.D)&&key(r.D)!==key(shared.D);
  const changedSerial=filled(r.A)&&(!shared||serial(r.A)!==serial(shared.A));
  const starts=changedSerial||!shared||changedName||(changedAsset&&!filled(r.B))||row.number!==previous+1;
  if(starts){shared={};parentSerial=serial(r.A);}
  else for(const c of 'ABCDEFGH')if(!filled(r[c])&&filled(shared[c]))r[c]=shared[c];
  for(const c of 'ABCDEFGH')if(filled(r[c]))shared[c]=r[c];
  previous=row.number;previousStretch=Number(r.I);previousEnd=r.N;prior=r;
  return {...row,cells:r,parentSerial};
 });
}

// Score a canonical view of each worksheet. Keep the published entries in their
// original coordinates for the row viewer, downloads and future re-scoring.
const kindOf=name=>/^1\s/.test(name)?0:/^2\s/.test(name)?1:/^3\s/.test(name)?2:/maintenance/i.test(name)?3:/general|genaral|basic road/i.test(name)?4:-1;
const identityHeaders={
 A:/^(?:sl|serial) no(?: number)?$|^serial number$/,
 B:/^(?:road name(?: ce road list)?|name of road)$/,
 C:/^(?:listed )?road length(?: km)?$/,
 D:/^price asset id$/,
 E:/^corr(?:ected|ceted|ecetd) road name$/,
 F:/^road class$/,
 G:/^(?:road number(?: only for sh| for sh only)?|sh number)$/
};
const commonHeaders={
 mapped:/^mapped(?: route fully correct)?(?: yes no)?$/,
 gis:/^(?:reference gis feature ids?(?: in the road file)?|feature id)$/,
 start:/^start (?:location|loaction|place)$/,
 end:/^end (?:location|place)$/,
 from:/^start chainage(?: m)?$/,
 to:/^end chainage(?: m)?$/,
 within:/^continues into other sections in this district\b|^adjacent sections$/,
 adjacent:/^adjacent pwd sections through which the road passes$|^section details$/,
 outside:/^continues into another district\b|^other districts$/,
 district:/^other district name(?:s| s)?$|^district details$/,
 elsewhere:/^adjacent (?:pwd )?sections in other districts\b/,
 remarks:/^remarks?$/
};
const {mapped,gis,start,end,from,to,within,adjacent,outside,district,elsewhere,remarks}=commonHeaders;
const listedHeaders={...identityHeaders,H:/^single stretch\b/,I:/^actual length(?: km)?$/,J:from,K:to,L:start,M:end,N:gis,O:mapped,P:within,Q:adjacent,R:outside,S:district,T:elsewhere,U:remarks};
const headersByKind=[
 listedHeaders,
 {...identityHeaders,H:/^total stretches(?: in this section)?$/,I:/^stretch (?:no|number)$/,J:/^(?:reason for sep[ae]rate stretch|segmentation reason)$/,K:/^(?:if other in j column explain|other reason)$/,L:/^(?:surveyed )?stretch length(?: km)?$/,M:from,N:to,O:start,P:end,Q:gis,R:mapped,S:within,T:adjacent,U:outside,V:district,W:elsewhere,X:remarks},
 listedHeaders,
 {A:identityHeaders.A,B:/^section label$/,C:/^(?:road name|name of road)$/,D:from,E:to,F:/^pwd road section name$/,H:/^year of last reconstruction\b/,I:/^year of last overlay\b/,J:/^year of last resurfacing\b/,K:/^year of last preventative treatment\b/,L:/^most recent surfacing thickness\b/,M:/^previous old surfacing thickness\b/,N:remarks},
 {A:identityHeaders.A,B:/^(?:road name|name of road)$/,C:/^economic importance$/,D:/^connection to economic corridors$/,E:/^traffic volume$/,F:/^share of commercial ve(?:hicle|chicle)s?$/,G:/^public transport$/,H:/^road condition$/,I:/^climate impact$/,J:remarks}
];
const heading=v=>String(v??'').normalize('NFKC').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
function headerColumns(sheet,kind){
 if(Array.isArray(sheet.columns))return sheet.columns;
 return Object.entries(sheet.rows.find(r=>r.number===(kind<3?2:1))?.cells??{}).filter(([,v])=>filled(v)).map(([key,label])=>({key,label}));
}
function worksheetForScoring(sheet){
 const kind=kindOf(sheet.name), schema=headersByKind[kind];
 if(!schema)return sheet;
 const columns=headerColumns(sheet,kind).map(c=>({key:c.key,label:heading(c.label)}));
 const found=new Map();
 for(const {key:source,label} of columns){
  if(!/^[A-Z]+$/.test(source))continue;
  const candidates=Object.keys(schema).filter(target=>schema[target].test(label));
  if(candidates.length===1){const target=candidates[0];if(!found.has(target))found.set(target,[]);found.get(target).push(source);}
 }
 const allStationary=[...found].every(([target,sources])=>sources.includes(target));
 const fromSource=new Map();const duplicate=[];
 for(const [target,sources] of found){
  // Known intact legacy template with a duplicate "Serial No." over road name.
  if(sources.length>1&&!(kind===0&&target==='A'&&allStationary&&sources.length===2&&sources.includes('A')&&sources.includes('B'))){duplicate.push(target);continue;}
  fromSource.set(sources.includes(target)?target:sources[0],target);
 }
 const used=new Set(fromSource.values());
 // Keep known legacy label defects only on otherwise unshifted templates.
 // Never use a fixed letter to fill a missing field on a shifted worksheet.
 if(kind===0&&allStationary&&found.size>=18){
  const at=c=>columns.find(x=>x.key===c)?.label??'';
  const legacy={B:!at('B')||at('B')==='serial no',E:/^\d+(?: \d+)?$/.test(at('E')),R:at('R')==='no'};
  for(const [c,allow] of Object.entries(legacy))if(allow&&!used.has(c)&&!fromSource.has(c)){fromSource.set(c,c);used.add(c);}
 }
 const must=kind===0?'BDEFHIJKLMNOPR':kind===1?'BDHIJLMNOPQRSU':kind===4?'BCDEFGHI':'';
 const presentRows=sheet.rows.some(r=>r.number>(kind<3?2:1)&&Object.entries(r.cells).some(([c,v])=>c!=='A'&&filled(v)));
 const missing=[...must].filter(k=>!used.has(k));
 const headerIssue=presentRows&&(duplicate.length||missing.length)?'Check worksheet headers in '+sheet.name+' (missing or ambiguous field labels).':null;
 if(!headerIssue&&[...fromSource].every(([source,target])=>source===target)&&sheet.rows.every(r=>Object.keys(r.cells).every(c=>fromSource.has(c))))return sheet;
 const rows=sheet.rows.map(r=>({number:r.number,cells:Object.fromEntries([...fromSource].map(([source,target])=>[target,r.cells[source]]))}));
 return {...sheet,rows,headerIssue};
}

export function scoreWorkbook(raw,options){
 const by=new Map(raw.map(worksheetForScoring).map(t=>[kindOf(t.name),t]));
 const listed=active(by.get(0)?.rows||[],2).filter(r=>filled(r.cells.B)||filled(r.cells.E));
 const singles=listed.filter(r=>key(r.cells.H)!=='no'),split=listed.filter(r=>key(r.cells.H)==='no');
 const base=listed.length,tabs=[];
 for(const [kind,t] of by){if(kind<0)continue;
  if(kind===0){const scored=scoreSheet(t.name,singles,0,0);scored.notApplicable=listed.length>0&&singles.length===0;tabs.push(scored);}
  if(kind===2)tabs.push({...scoreSheet(t.name,t.rows,base,kind),excluded:kind===2});
 }
 const seg=by.get(1),segRows=segmentedRows(active(seg?.rows||[],2),options),used=new Set();let required=0,done=0,stretchTarget=0,stretchRows=0,unknown=0;
 const parentIdentities=new Map(listed.map(p=>[p,[p.cells.B,p.cells.E].filter(filled).map(identity)]));
 const segmentParents=new Map(segRows.map(r=>{const ids=[r.cells.B,r.cells.E].filter(filled).map(identity);return [r,listed.filter(p=>parentIdentities.get(p).some(n=>ids.includes(n)))];}));
 // Pala dashboard reconciliation approved for this exact parent and pair only.
 // Do not rewrite source names, PRICE IDs or chainages.
 const palaParent=split.filter(r=>key(r.cells.D)==='pw05010504016359'&&key(r.cells.E)==='pala mevida road');
 const palaPair=segRows.filter(r=>key(r.cells.D)==='pw05010504016575'&&key(r.cells.B)==='pala mevida'&&key(r.cells.E)==='pala mevida');
 const palaAlias=options?.allowPalaMevida===true&&palaParent.length===1&&
  listed.filter(r=>key(r.cells.D)==='pw05010504016359').length===1&&
  !listed.some(r=>key(r.cells.D)==='pw05010504016575')&&
  palaPair.length===2&&palaPair.every(r=>(Number(r.cells.H)===2||(Number(r.cells.I)===2&&!filled(r.cells.H)))&&segmentParents.get(r).length===0)&&palaPair.some(r=>Number(r.cells.I)===1&&Number(r.cells.H)===2)&&
  [1,2].every(n=>palaPair.some(r=>Number(r.cells.I)===n));
 for(const road of split){
  const aliases=[road.cells.B,road.cells.E].filter(filled).map(roadKey);
  const roadSerial=serial(road.cells.A),uniqueSerial=roadSerial&&listed.filter(r=>serial(r.cells.A)===roadSerial).length===1;
  const uniqueName=name=>listed.filter(r=>[r.cells.B,r.cells.E].filter(filled).map(roadKey).includes(name)).length===1;
  const asset=key(road.cells.D),uniqueAsset=filled(road.cells.D)&&listed.filter(r=>key(r.cells.D)===asset).length===1;
  const matches=segRows.filter(r=>{
   const namedParents=segmentParents.get(r);
   if(namedParents.length===1)return namedParents[0]===road;
   if(palaAlias&&palaPair.includes(r))return road===palaParent[0];
   // A unique PRICE asset identifies the parent even when stretch names differ.
   if(uniqueAsset&&filled(r.cells.D))return key(r.cells.D)===asset;
   const names=[r.cells.B,r.cells.E].filter(filled).map(roadKey);
   if(names.some(name=>aliases.includes(name)&&uniqueName(name)))return true;
   // Serial fallback requires two shared name tokens; a serial alone is not identity.
   const tokens=name=>name.split(' ').filter(t=>!['road','roads','link','branch'].includes(t));
   const sameToken=(t,u)=>u===t||(Math.min(t.length,u.length)>=6&&(u.startsWith(t)||t.startsWith(u)));
   return uniqueSerial&&r.parentSerial===roadSerial&&names.some(name=>aliases.some(alias=>new Set(tokens(alias).filter(t=>tokens(name).some(u=>sameToken(t,u)))).size>=2));
  });
  matches.forEach(r=>used.add(r));
  const declared=Math.max(0,...matches.map(r=>Number(r.cells.H)||0));
  const distinct=new Map();for(const r of matches){const n=Number(r.cells.I);if(Number.isInteger(n)&&n>0&&!distinct.has(n))distinct.set(n,r);}
  // A grouped row can explicitly describe several numbered stretches.
  for(const r of matches){
   if(Number.isInteger(Number(r.cells.I))&&Number(r.cells.I)>0)continue;
   const numbers=[...String(r.cells.I??'').matchAll(/\b(?:stretch|segment)\s*(?:no\.?\s*)?(\d+)\b/gi)].map(m=>Number(m[1]));
   for(const n of new Set(numbers))if(n>0&&Number.isInteger(declared)&&declared>0&&n<=declared&&!distinct.has(n))distinct.set(n,r);
  }
  // An entered stretch without its number earns partial credit, not zero for the whole row.
  const unnumbered=matches.filter(r=>!filled(r.cells.I)&&'LMNOPQR'.split('').some(c=>filled(r.cells[c])));
  for(const r of unnumbered){let n=1;while(distinct.has(n))n++;distinct.set(n,r);}
  const expected=Math.max(1,declared,...distinct.keys());if(!declared)unknown++;
  let roadDone=0;for(const [n,r] of distinct){const one=scoreSheet('',[r],0,1);roadDone+=progress(one);}
  // One unit per parent road, split evenly across its declared stretches.
  required+=1;done+=roadDone/expected;stretchTarget+=expected;stretchRows+=distinct.size;
 }
 if(seg)tabs.push({name:seg.name,kind:1,rows:stretchRows,target:stretchTarget,filled:done,required,notApplicable:split.length===0,roadCount:split.length,unknown,unmatched:segRows.filter(r=>!used.has(r)).length,nil:false,locked:true});
 for(const kind of [3,4]){
 const general=by.get(kind);if(!general)continue;
 const nameColumn=kind===3?'C':'B',fieldsPerRoad=kind===3?10:8;
  const roads=new Map();for(const r of listed){const id=key(r.cells.B)||key(r.cells.E);if(!roads.has(id))roads.set(id,[r.cells.B,r.cells.E].filter(filled).map(key));}
  const rows=active(general.rows,1);let count=0,matched=0;const consumed=new Set();
  const groups=[...roads.values()],matchedGroups=new Set();
  const credit=(aliases,candidates)=>{const best=candidates.sort((a,b)=>scoreSheet('',[b],0,kind).filled-scoreSheet('',[a],0,kind).filled)[0];consumed.add(best);matchedGroups.add(aliases);count+=scoreSheet('',[best],0,kind).filled;matched++;};
  // Reserve exact matches before considering spelling variants.
  for(const aliases of groups){const candidates=rows.filter(r=>!consumed.has(r)&&(aliases.includes(key(r.cells[nameColumn]))||(aliases.map(identity).includes(identity(r.cells[nameColumn]))&&groups.filter(a=>a.map(identity).includes(identity(r.cells[nameColumn]))).length===1)));if(candidates.length)credit(aliases,candidates);}
  if(kind===4){
   const possible=new Map(rows.filter(r=>!consumed.has(r)).map(r=>[r,groups.filter(a=>a.some(n=>nearGeneralName(n,r.cells[nameColumn])))]));
   for(const aliases of groups.filter(a=>!matchedGroups.has(a))){
    const candidates=[...possible].filter(([r,g])=>!consumed.has(r)&&g.length===1&&g[0]===aliases).map(([r])=>r);
    // Multiple differently named candidates need review, not an arbitrary match.
    if(candidates.length&&new Set(candidates.map(r=>generalTokens(r.cells[nameColumn]).join(' '))).size===1)credit(aliases,candidates);
   }
  }
  tabs.push({name:general.name,kind,rows:matched,target:roads.size,filled:count,required:roads.size*fieldsPerRoad,nil:false,maintenanceVersion:kind===3?6:undefined,unmatched:rows.length-consumed.size});
 }
 for(const t of tabs){const issue=by.get(t.kind)?.headerIssue;if(issue){t.missing=true;t.headerIssue=issue;}}
 return {base,tabs,roadCounts:{single:singles.length,segmented:split.length}};
}
// Dashboard-only Attingal classification correction. Raw worksheet entries
// remain the published source and are intentionally not modified.
function attingalScoring(section){
 const raw=section.entries;
 const keyify=v=>key(v).replace(/[^a-z]/g,'');
 if(keyify(section.section)!=='thiruvananthapuramattingalroadsection')return {entries:raw,notes:[]};
 const listed=raw.find(t=>kindOf(t.name)===0),seg=raw.find(t=>kindOf(t.name)===1);
 if(!listed||!seg)return {entries:raw,notes:[]};
 const canon=worksheetForScoring(listed), stretch=worksheetForScoring(seg);
 if(canon.headerIssue||stretch.headerIssue)return {entries:raw,notes:[]};
 const single=headerColumns(listed,0).filter(c=>listedHeaders.H.test(heading(c.label)));
 if(single.length!==1)return {entries:raw,notes:[]};
 const exact=(row,id,name,end)=>Number(row.cells.D)===id&&keyify(row.cells.B)===keyify(name)&&String(row.cells.J).trim()!==''&&Number(row.cells.J)===0&&Number(row.cells.K)===end;
 const fixes=[
  [17696,'Attingal - Chirayinkil Road',6800,'no','YES'],
  [17940,'Perumkuzhi - Perumkuzhikadavu Road',1000,'yes','NO']
 ];
 const matches=fixes.map(([id,name,end,before,after])=>({rows:canon.rows.filter(r=>exact(r,id,name,end)),before,after,name}));
 if(matches.some(x=>x.rows.length!==1||![x.before,key(x.after)].includes(key(x.rows[0].cells.H))))return {entries:raw,notes:[]};
 const sr=segmentedRows(active(stretch.rows,2));
 const perum=sr.filter(r=>Number(r.cells.D)===17940&&keyify(r.cells.B)===keyify(fixes[1][1]));
 if(sr.some(r=>Number(r.cells.D)===17696||keyify(r.cells.B)===keyify(fixes[0][1]))||perum.length!==2||
    ![1,2].every(i=>perum.some(r=>Number(r.cells.I)===i&&Number(r.cells.H)===2)))return {entries:raw,notes:[]};
 const use=matches.filter(x=>key(x.rows[0].cells.H)===x.before);
 if(!use.length)return {entries:raw,notes:[]};
 const overrides=new Map(use.map(x=>[x.rows[0].number,x.after]));
 const notes=use.map(x=>x.name+' (“Single Stretch?” scores as '+x.after+'; source entry is '+x.before.toUpperCase()+')');
 const rows=listed.rows.map(r=>overrides.has(r.number)?{...r,cells:{...r.cells,[single[0].key]:overrides.get(r.number)}}:r);
 return {entries:raw.map(t=>t===listed?{...listed,rows}:t),notes};
}
export function normalize(data){for(const s of data.sections){let scored;if(s.entries?.some(t=>/^1\s/.test(t.name))){const scoring=attingalScoring(s);s.scoreAdjustments=scoring.notes;scored=scoreWorkbook(scoring.entries,{allowPalaMevida:key(s.division)==='kottayam'&&key(s.section)==='pala road section',allowQuoteDitto:key(s.division)==='kozhikode'&&/^vatakara(?: road)? section$/.test(key(s.section).replace(/_+$/,''))});for(const t of scored.tabs){s.tabs=s.tabs.filter(old=>old.kind!==t.kind);s.tabs.push(t);}}if(s.entries?.some(t=>/^1\s/.test(t.name))&&s.entries.some(t=>/^2\s/.test(t.name))){const updated=scored?.tabs.find(t=>t.kind===1);if(updated){s.tabs=s.tabs.filter(t=>t.kind!==1);s.tabs.push(updated);if(data.warnings){data.warnings=data.warnings.filter(w=>!(w.startsWith(s.section+': ')&&(w.includes('unmatched Segmented roads rows')||w.includes('segmented roads have no total stretch count'))));if(updated.unmatched)data.warnings.push(s.section+': '+updated.unmatched+' unmatched Segmented roads rows excluded; check road names.');if(updated.unknown)data.warnings.push(s.section+': '+updated.unknown+' segmented roads have no total stretch count; minimum one pending stretch used.');}}}for(let k=0;k<5;k++)if(!s.tabs.some(t=>t.kind===k))s.tabs.push({name:labels[k],kind:k,rows:0,target:0,filled:0,required:0,missing:true});if(data.warnings){
 data.warnings=data.warnings.filter(w=>!w.startsWith(s.section+': Check worksheet headers in '));
 for(const t of s.tabs)if(t.headerIssue)data.warnings.push(s.section+': '+t.headerIssue);
}for(const t of s.tabs)t.excluded=[2,3].includes(t.kind);}return data;}
function xml(str){const d=new DOMParser().parseFromString(str,'application/xml');if(d.getElementsByTagName('parsererror').length)throw Error('Invalid workbook XML');return d;}
const tags=(el,name)=>[...el.getElementsByTagNameNS('*',name)];
async function textFile(zip,path){const f=zip.file(path);if(!f)throw Error('Missing workbook component: '+path);return await f.async('string');}
async function readWorkbook(bytes){
 const zip=await JSZip.loadAsync(bytes);let expanded=0;for(const f of Object.values(zip.files)){expanded+=f._data?.uncompressedSize||0;}if(expanded>100*1024*1024)throw Error('Workbook exceeds 100 MB expanded limit');
 const strings=zip.file('xl/sharedStrings.xml')?tags(xml(await textFile(zip,'xl/sharedStrings.xml')),'si').map(e=>tags(e,'t').map(t=>t.textContent).join('')):[];
 const rel=new Map(tags(xml(await textFile(zip,'xl/_rels/workbook.xml.rels')),'Relationship').map(e=>[e.getAttribute('Id'),e.getAttribute('Target')]));
 const sheets=[];
 for(const el of tags(xml(await textFile(zip,'xl/workbook.xml')),'sheet')){
  const name=el.getAttribute('name'),id=el.getAttribute('r:id')||el.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id');
  const target=rel.get(id);if(!target)throw Error('Worksheet relationship missing');const path=target.startsWith('/')?target.slice(1):'xl/'+target.replace(/^\.\//,'');
  const source=await textFile(zip,path),rows=[];
  const decode=v=>v.replace(/&(#x[0-9a-f]+|#[0-9]+|amp|lt|gt|quot|apos);/gi,(_,c)=>c[0]==='#'?String.fromCodePoint(c[1].toLowerCase()==='x'?parseInt(c.slice(2),16):parseInt(c.slice(1),10)):({amp:'&',lt:'<',gt:'>',quot:String.fromCharCode(34),apos:String.fromCharCode(39)}[c]));
  for(const row of source.matchAll(/<(?:\w+:)?row\b([^>]*?)>([\s\S]*?)<\/(?:\w+:)?row>/g)){
   const number=Number(row[1].match(/\br="([0-9]+)"/)?.[1]),cells={};
   for(const c of row[2].matchAll(/<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)){
    if(!c[2])continue;
    const address=c[1].match(/\br="([^"]+)"/)?.[1]||'',col=address.replace(/[0-9]/g,'');
    if(!/^[A-Z]{1,3}$/.test(col))continue;
    let v=c[2].match(/<(?:\w+:)?v(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?v>/)?.[1]??null;
    const type=c[1].match(/\bt="([^"]+)"/)?.[1];
    if(type==='s'&&v!==null)v=strings[Number(v)];
    else if(type==='inlineStr')v=[...c[2].matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g)].map(x=>decode(x[1])).join('');
    else if(v!==null)v=decode(v);
    if(v!==null&&v!==undefined&&String(v).trim())cells[col]=v;
   }
   if(Object.keys(cells).length)rows.push({number,cells});
  }
  sheets.push({name,rows});
 }return sheets;
}
export function viewableEntries(raw){
 return raw.map(t=>{const headerNumber=/^[123]\s/.test(t.name.trim())?2:1;
 const header=t.rows.find(r=>r.number===headerNumber)?.cells||{};
 const columns=Object.keys(header).filter(c=>filled(header[c])&&!/contact|phone|mobile|email/i.test(String(header[c]))).map(key=>({key,label:String(header[key])}));
 const rows=t.rows.filter(r=>r.number>headerNumber&&columns.some(c=>c.key!=='A'&&filled(r.cells[c.key]))).map(r=>({number:r.number,cells:Object.fromEntries(columns.map(c=>[c.key,r.cells[c.key]??'']))}));
 return {name:t.name,columns,rows};
 });
}
export async function analyzeZip(file,onProgress=()=>{}){
 if(file.size>150*1024*1024)throw Error('Please use a ZIP smaller than 150 MB.');
 const zip=await JSZip.loadAsync(await file.arrayBuffer());let total=0;for(const f of Object.values(zip.files)){total+=f._data?.uncompressedSize||0;}if(total>750*1024*1024)throw Error('ZIP expands beyond the 750 MB limit.');
 let files=Object.values(zip.files).filter(f=>!f.dir&&!f.name.startsWith('__MACOSX/')&&!f.name.split('/').pop().startsWith('~$')&&/\.xlsx$/i.test(f.name));
 if(!files.length)throw Error('No .xlsx workbooks found. Keep division folders inside the ZIP.');if(files.length>1000)throw Error('Maximum 1,000 workbooks per ZIP.');
 const prefixes=files.map(f=>f.name.split('/')[0]);const strip=files.every(f=>f.name.includes('/'))&&new Set(prefixes).size===1;
 const sections=[],excluded=[],warnings=[];
 for(let i=0;i<files.length;i++){
  const file=files[i],parts=file.name.split('/').slice(strip?1:0);if(parts.length<2){excluded.push(file.name);continue;}
  const s={division:parts[0],subdivision:parts.length>2?parts.slice(1,-1).join(' / '):'Not supplied',section:parts.at(-1).replace(/\.xlsx$/i,''),path:file.name,base:0,tabs:[]};
  try{if((file._data?.uncompressedSize||0)>30*1024*1024)throw Error('Workbook exceeds 30 MB');
   const raw=await readWorkbook(await file.async('uint8array'));
   Object.assign(s,scoreWorkbook(raw));s.entries=viewableEntries(raw);
   const seen=new Set(s.tabs.map(t=>t.kind));
   if(seen.size<5)warnings.push(s.section+': missing '+labels.filter((_,k)=>!seen.has(k)).join(', '));
   for(const t of s.tabs){if(t.unmatched)warnings.push(s.section+': '+t.unmatched+' unmatched '+labels[t.kind]+' rows excluded; check road names.');if(t.unknown)warnings.push(s.section+': '+t.unknown+' segmented roads have no total stretch count; minimum one pending stretch used.');}

  }catch(e){s.error=e.message;warnings.push(s.section+': '+e.message+'; counted as 0% pending review.');}
  sections.push(s);onProgress(i+1,files.length,s.section);await new Promise(r=>setTimeout(r,0));
 }
 if(!sections.length)throw Error('No section workbooks inside division folders. ZIP the parent folder containing your divisions.');
 return normalize({sections,excluded,warnings,fileName:file.name,loadedAt:new Date().toISOString()});
}
