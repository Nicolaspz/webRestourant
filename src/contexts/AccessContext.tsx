'use client';
import {createContext,useContext,useEffect,useState,useCallback,useRef,ReactNode} from 'react';
import {usePathname} from 'next/navigation';
import {AuthContext} from './AuthContext';
import {cachedGet} from '@/services/api';
import {CenterScreenLoader} from '@/components/ui/center-screen-loader';
type Access={role:string;permissions:string[];allAreas:boolean;areaIds:string[]};
import { canAccessScreen } from '@/utils/screenAccess';
export { screenPermissions } from '@/utils/screenAccess';
const Context=createContext({access:null as Access|null,loading:true,can:(_key:string):boolean=>false,canScreen:(_path:string):boolean=>false,refresh:async()=>{}});
export const useAccess=()=>useContext(Context);
export function AccessProvider({children}:{children:ReactNode}) {
 const {user}=useContext(AuthContext);
 const [access,setAccess]=useState<Access|null>(null);
 const [loading,setLoading]=useState(true);
 const scope = `${user?.id || ''}:${user?.organizationId || ''}:${user?.token || ''}`;
 const activeScope = useRef(scope);
 activeScope.current = scope;
 const load=useCallback(async(force=false)=>{
  if(!user?.id){setAccess(null);setLoading(false);return;}
  try{
   const response=await cachedGet<Access>('/access',{},60000,force);
   if(activeScope.current===scope)setAccess(response.data);
  }
  catch(error:any){
   if(activeScope.current===scope){
    const status=error?.response?.status;
    // Falhas transitórias de rede/servidor não devem remover permissões
    // que já foram validadas nesta sessão. Uma recusa explícita invalida-as.
    if(status===401||status===403)setAccess(null);
   }
  }
  finally{if(activeScope.current===scope)setLoading(false);}
 },[scope,user?.id]);
 const refresh=useCallback(()=>load(true),[load]);
 useEffect(()=>{
  setAccess(null);setLoading(true);void load();
  const revalidate=()=>{if(document.visibilityState==='visible')void load();};
  const timer=setInterval(revalidate,60000);
  window.addEventListener('focus',revalidate);
  return()=>{clearInterval(timer);window.removeEventListener('focus',revalidate);};
 },[load]);
 const can=(key:string)=>!!access&&(access.role==='SUPER ADMIN'||(key!=='super'&&access.permissions.includes(key)));
 const canScreen=(path:string)=>canAccessScreen(access,path);
 return <Context.Provider value={{access,loading,can,canScreen,refresh}}>{children}</Context.Provider>;
}
export function AccessGate({children}:{children:ReactNode}) {
 const path=usePathname();const {loading,access,canScreen,refresh}=useAccess();
 if(loading) return <CenterScreenLoader />;
 if(!access) return <section role="alert" className="m-6 rounded-xl border bg-card p-6 text-card-foreground">
  <p>Não foi possível validar o acesso neste momento.</p>
  <button type="button" onClick={()=>void refresh()} className="mt-3 rounded-md border px-4 py-2 text-sm font-medium hover:bg-muted">Tentar novamente</button>
 </section>;
 if(!canScreen(path)) return <section className="p-6"><h1>Acesso negado</h1></section>;
 return <>{children}</>;
}
