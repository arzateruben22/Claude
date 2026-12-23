import {useEffect,useState} from 'react';
import {createPortal} from 'react-dom';
import {AgeGate} from '../ui/Store';
import {IOS_APP} from '../platform';
import {ageState,validEmail} from '../store/account';
import {onStoreChange} from '../store/bus';
import {CLUB_LINKS,carWaiting} from '../store/iap';
import {has} from '../store/entitlements';
import {deletingLoses} from '../store/hypercar';
import {authority} from './authority';
import {accountId,cloudEnabled} from './cloudAuth';
import {previousSave,queueRestore,type Snapshot} from './cloudSave';
import {cloudProblem,consent,optedIn,readSave,restorePurchases,signIn,signOut,writeSave,removeAccount,selectCloudWallet} from './cloud';
import './cloud.css';

function SafeEmblem(){
  return <svg aria-hidden="true" viewBox="0 0 80 72" fill="none">
    <defs>
      <linearGradient id="save-metal" x1="0" x2="1" y1="0" y2="1">
        <stop stopColor="#e4ffff"/><stop offset=".53" stopColor="#72d7fa"/><stop offset="1" stopColor="#a29bfa"/>
      </linearGradient>
    </defs>
    <path d="M40 2 69 14v18Q69 57 40 70 11 57 11 32V14Z" fill="#09162b" fillOpacity=".62" stroke="#93cdef" strokeOpacity=".37"/>
    <path d="M40 8 63 18v14Q63 52 40 63 17 52 17 32V18Z" fill="#3379b0" fillOpacity=".25" stroke="url(#save-metal)" strokeWidth="1.5"/>
    <path d="M32 32v-4a8 8 0 0 1 16 0v4" stroke="#d4f8ff" strokeWidth="3"/>
    <rect x="27" y="31" width="26" height="19" rx="4" fill="url(#save-metal)"/>
    <path d="M40 38v5" stroke="#143653" strokeWidth="3" strokeLinecap="round"/>
    <path d="m5 37 1.7 5L12 44l-5.3 1.7L5 51l-1.4-5.3L0 44l3.6-2zm62-34 1.4 4.6L73 9l-4.6 1.4L67 15l-1.4-4.6L61 9l4.6-1.4z" fill="#b4eaff"/>
  </svg>;
}

export function CloudAccount(){
  const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
  const [save,setSave]=useState<Snapshot|null>(null),[confirm,setConfirm]=useState<'save'|'restore'|'undo'|'delete'|''>('');
  const [email,setEmail]=useState(''),[,tick]=useState(0);
  const id=accountId(),remote=!!authority();
  useEffect(()=>{
    const update=()=>tick(v=>v+1);
    const off=onStoreChange(update);
    window.addEventListener('ocu:cloud',update);
    return ()=>{off();window.removeEventListener('ocu:cloud',update);};
  },[]);
  useEffect(()=>{setSave(null);setConfirm('');},[id]);
  useEffect(()=>{
    if(!open)return;
    const close=(e:KeyboardEvent)=>{
      if(e.key==='Escape'){e.stopImmediatePropagation();if(!busy)setOpen(false);}
    };
    window.addEventListener('keydown',close,true);
    return ()=>window.removeEventListener('keydown',close,true);
  },[open,busy]);
  async function run(task:()=>Promise<string>){
    if(busy)return;
    setBusy(true);setMessage('');
    try{setMessage(await task());}catch(e){setMessage(e instanceof Error?e.message:'Check your connection and try again.');}
    finally{setConfirm('');setBusy(false);}
  }
  async function login(provider:'apple'|'email'){
    if(provider==='email'&&!validEmail(email))return 'Enter a valid email address.';
    const ok=await signIn(provider,email);
    setEmail('');
    return ok?'Signed in.':provider==='email'?'Open the email link in this tab.':'Continue with Apple.';
  }
  function apply(){
    void run(async()=>{
      if(confirm==='delete'){
        return await removeAccount()?'Account deleted. Local progress is unchanged.':'Continue with Apple to confirm deletion.';
      }
      if(confirm==='save'&&save){
        const current=await writeSave(save);setSave(current);
        return 'Backup saved. Version '+current.revision+'.';
      }
      const choice=confirm==='undo'?previousSave():save;
      if(choice)queueRestore(choice);
      return 'Reloading your drive…';
    });
  }
  return <>
    <button type="button" className="btn oc-account" data-cloud-entry onClick={()=>setOpen(true)}>Account &amp; saves</button>
    {open&&createPortal(<div className="oc-account-layer">
      <div role="dialog" className="oc-cloud" aria-modal="true" aria-labelledby="oc-account-title">
        <button type="button" data-cloud-close disabled={busy} aria-label="Close account" autoFocus onClick={()=>setOpen(false)}>
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m6 6 12 12M6 18 18 6"/></svg>
        </button>
        <small>OC Ultra · Test mode</small>
        <h2 id="oc-account-title">Account &amp; saves</h2>
        <div className="oc-safe">
          <div><b>{id?'Cloud account':'On this device'}</b>
          <p className={id?'oc-signed':undefined}>{id?(remote?'Signed in · Cloud wallet':'Signed in · Device wallet'):cloudEnabled?'Signed out · Offline wallet':'Your drives, cars and rewards stay here.'}</p></div>
          <SafeEmblem/>
        </div>
        {!cloudEnabled?<><h3>Offline play</h3>
          <p>Cloud backup and Sign in with Apple are unavailable in this build. You can keep playing without an account.</p>
          <p>No gameplay data is sent to a server. Keep this device’s game data to retain your save.</p></>:
        ageState()==='under13'?<p>Accounts are unavailable. Keep playing offline.</p>:
        ageState()!=='ok'?<AgeGate/>:!id?
          <fieldset disabled={busy} data-cloud-open>
            <p>Use one account across devices. Your offline wallet stays separate.</p>
            <button className="oc-apple" onClick={()=>void run(()=>login('apple'))}>Sign in with Apple</button>
            {!IOS_APP&&<form onSubmit={e=>{e.preventDefault();void run(()=>login('email'));}}>
              <label>Email address<input value={email} autoComplete="email" type="email" required maxLength={254} onChange={e=>setEmail(e.target.value)}/></label>
              <button className="oc-primary" type="submit">Send sign-in link</button>
            </form>}
          </fieldset>:
          <fieldset disabled={busy}>
            <p>Cloud backups include your driver name, driving progress and settings. Goals, free gems, cases and pass progress stay on this device, even when you sign in.</p>
            {save&&<p>{save.revision?'Saved version '+save.revision+' · '+Math.floor(Number(save.data['tsu.profile']?.xp||0))+' XP':'No cloud save yet.'}</p>}
            {confirm==='delete'?<>
              <h3>Delete your cloud account?</h3>
              <p>This permanently removes your cloud save, wallet, purchases in the sandbox and analytics. Your offline progress stays here. Apple may ask you to confirm your identity.</p>
              {deletingLoses({plaque:has('plaque-founder-edition'),waiting:carWaiting(id)}).map(t=><p key={t} data-delete-founder role="alert"><b>{t}</b></p>)}
              <p>Deleting the account won’t cancel Apple subscriptions. Manage them separately to stop renewals.</p>
              <a href={CLUB_LINKS.manage}>Manage Apple subscriptions</a>
              <button className="oc-primary" onClick={()=>setConfirm('')}>Keep my account</button>
              <button data-delete-cloud onClick={apply}>Permanently delete account</button>
            </>:confirm?<><p>{confirm==='save'?'Replace the server copy with this device’s current progress?':'Replace local progress and reload? A copy of your current save will stay on this device.'}</p>
              <button className="oc-primary" onClick={apply}>Confirm</button><button onClick={()=>setConfirm('')}>Cancel</button></>:<>
              <p>{remote?'You’re viewing your separate cloud wallet. Switch back to see the goals and rewards you earned on this device.':'Switch to the cloud wallet to use Apple sandbox purchases and claim Club benefits. Balances stay separate.'}</p>
              <button className="oc-wallet oc-primary" onClick={()=>selectCloudWallet(!remote)}>
                <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M20 10V6H5a2 2 0 0 1 0-4h12v4M3 4v14a2 2 0 0 0 2 2h15v-5m1-5h-5a2.5 2.5 0 0 0 0 5h5z"/></svg>
                {remote?'Use device wallet':'Use cloud wallet'}
              </button>
              <button className="oc-backup" onClick={()=>void run(async()=>{setSave(await readSave());return '';})}>
                <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M6 18a4.5 4.5 0 1 1-.1-9A6.5 6.5 0 0 1 18.5 8a5 5 0 0 1-.5 10M8 14l3 3 5-6"/></svg>
                Check cloud save
              </button>
              {save&&<button onClick={()=>setConfirm('save')}>Back up this device</button>}
              {!!save?.revision&&<button onClick={()=>setConfirm('restore')}>Restore and reload</button>}
              {previousSave()&&<button onClick={()=>setConfirm('undo')}>Return to previous local save</button>}
              {IOS_APP&&<><button onClick={()=>void run(async()=>String(await restorePurchases())+' Apple transactions verified.')}>Restore purchases</button>
                <a href={CLUB_LINKS.manage}>Manage subscriptions</a></>}
              <label className="oc-analytics"><input type="checkbox" checked={optedIn()} onChange={e=>consent(e.target.checked)}/>Share activity days and store steps with OC Ultra for analytics. Optional, no third-party trackers.</label>
              <div className="oc-actions">
                <button onClick={()=>{signOut();setMessage('Signed out.');}}>Sign out</button>
                <button data-delete-cloud onClick={()=>{setConfirm('delete');setMessage('');}}>Delete account</button>
              </div>
            </>}
          </fieldset>}
        {cloudEnabled&&CLUB_LINKS.privacy&&<a href={CLUB_LINKS.privacy}>Privacy policy</a>}
        <p role="status">{busy?'Working…':message||cloudProblem}</p>
      </div>
    </div>,document.body)}
  </>;
}
