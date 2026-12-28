'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {AreaAlertTracker,pendingAreaItems} from '@/utils/areaOrderAlerts';
import type {GroupedOrder} from '@/types/orders';

type AlertSettings={delay:number;repeat:number};
const defaults:AlertSettings={delay:5,repeat:2};
export function useAreaOrderAlerts(scope:string,orders:GroupedOrder[],ready:boolean){
 const [settings,setSettings]=useState(defaults);
 const [enabled,setEnabled]=useState(false);
 const [error,setError]=useState('');
 const [message,setMessage]=useState('');
 const [overdueCount,setOverdueCount]=useState(0);
 const context=useRef<AudioContext|null>(null);
 const current=useRef({orders,ready,enabled,settings});current.current={orders,ready,enabled,settings};
 const tracker=useRef(new AreaAlertTracker());
 const storageKey='mesaro:area-alerts:'+scope;
 useEffect(()=>{
  tracker.current=new AreaAlertTracker();setEnabled(false);setMessage('');setOverdueCount(0);setError('');setSettings(defaults);
  try{const saved=JSON.parse(localStorage.getItem(storageKey)||'null');if(saved)setSettings({delay:Number.isInteger(saved.delay)&&saved.delay>=1&&saved.delay<=60?saved.delay:5,repeat:Number.isInteger(saved.repeat)&&saved.repeat>=1&&saved.repeat<=30?saved.repeat:2});}catch{}
  return()=>{void context.current?.close().catch(()=>{});context.current=null;};
 },[storageKey]);
 const play=useCallback((reminder:boolean)=>{
  const ctx=context.current;
  if(!ctx||ctx.state!=='running'){setEnabled(false);setError('O navegador suspendeu o áudio. Clique em Activar som novamente.');return false;}
  // Short notification tones, with no music or external audio dependencies.
  try{for(let i=0;i<(reminder?3:2);i++){
   const at=ctx.currentTime+i*.22;const oscillator=ctx.createOscillator();const gain=ctx.createGain();
   oscillator.type='sine';oscillator.frequency.value=reminder?620:880;
   gain.gain.setValueAtTime(0,at);gain.gain.linearRampToValueAtTime(.16,at+.015);gain.gain.exponentialRampToValueAtTime(.001,at+.16);
   oscillator.connect(gain);gain.connect(ctx.destination);oscillator.start(at);oscillator.stop(at+.18);
   oscillator.onended=()=>{oscillator.disconnect();gain.disconnect();};
  }return true;}catch{setEnabled(false);setError('Não foi possível reproduzir o som neste equipamento.');return false;}
 },[]);
 const activate=useCallback(async()=>{
  setError('');
  try{
   const Audio=(window.AudioContext||(window as any).webkitAudioContext) as typeof AudioContext|undefined;
   if(!Audio)throw Error('Este navegador não suporta alertas sonoros.');
   if(!context.current||context.current.state==='closed')context.current=new Audio();
   await context.current.resume();
   if(play(false))setEnabled(true);
  }catch(e:any){setEnabled(false);setError(e.message||'Não foi possível activar o som.');}
 },[play]);
 useEffect(()=>{
  const check=()=>{
   const state=current.current;if(!state.ready)return;
   const now=Date.now();const next=tracker.current.evaluate(pendingAreaItems(state.orders),now,state.settings.delay,state.settings.repeat);
   setOverdueCount(next.overdue.length);
   if(next.newcomers.length)setMessage('Novo pedido: '+[...new Set(next.newcomers.map(item=>item.table))].join(', '));
   if(!state.enabled)return;
   if(next.newcomers.length){if(play(false))tracker.current.acknowledge(next.newcomers,now);}
   else if(next.due.length){setMessage(next.due.length+' item(ns) aguardam início da preparação.');if(play(true))tracker.current.acknowledge(next.due,now);}
  };
  check();const timer=setInterval(check,5000);return()=>clearInterval(timer);
 },[scope,orders,ready,play]);
 const changeSettings=(next:AlertSettings)=>{
  if(!Number.isInteger(next.delay)||next.delay<1||next.delay>60||!Number.isInteger(next.repeat)||next.repeat<1||next.repeat>30)return;
  setSettings(next);try{localStorage.setItem(storageKey,JSON.stringify(next));}catch{setError('Os tempos foram aplicados, mas não foi possível guardá-los neste navegador.');}
 };
 return {settings,changeSettings,enabled,activate,mute:()=>setEnabled(false),error,message,overdueCount};
}
