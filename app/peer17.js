'use strict';
window.makeFitnessPeer17=function(){
 if(typeof RTCPeerConnection!=='function'||!window.isSecureContext)throw Error('Use Fitness over HTTPS in a browser with WebRTC.')
 const peer=new RTCPeerConnection({iceServers:[],bundlePolicy:'max-bundle'})
 async function local(desc){
  await peer.setLocalDescription(desc)
  if(peer.iceGatheringState!=='complete'){
   await new Promise(resolve=>{
    const done=()=>{clearTimeout(timer);peer.removeEventListener('icegatheringstatechange',check);resolve()}
    const check=()=>{if(peer.iceGatheringState==='complete'||peer.signalingState==='closed')done()}
    const timer=setTimeout(done,4800)
    peer.addEventListener('icegatheringstatechange',check);check()
   })
  }
  if(!peer.localDescription?.sdp?.includes('a=candidate:'))throw Error('No local network route. Allow local network access and refresh the QR code.')
  return peer.localDescription.sdp
 }
 function watch(fail){
  let timer
  const state=()=>{
   const s=peer.connectionState||peer.iceConnectionState
   if(['connected','completed','closed','failed'].includes(s))clearTimeout(timer)
   if(s==='failed')fail()
   else if(s==='disconnected'){clearTimeout(timer);timer=setTimeout(fail,8000)}
  }
  peer.onconnectionstatechange=peer.oniceconnectionstatechange=state
  return ()=>{clearTimeout(timer);peer.onconnectionstatechange=peer.oniceconnectionstatechange=null}
 }
 return {peer,local,watch}
}

// This key travels in the QR URL fragment only. The server sees opaque packets.
window.motionKey17=async function(id,hex){
 if(!hex)hex=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('')
 if(!/^[a-f0-9]{64}$/.test(hex))throw Error('Invalid camera link. Scan a fresh code.')
 const encoder=new TextEncoder()
 const key=await crypto.subtle.importKey('raw',Uint8Array.from(hex.match(/../g),b=>parseInt(b,16)),{name:'AES-GCM'},false,['decrypt','encrypt'])
 const args=(iv,seq)=>({name:'AES-GCM',iv,additionalData:encoder.encode('vp3-motion17/'+id+'/'+seq)})
 return {hex,async encode(frame,seq){
  const iv=crypto.getRandomValues(new Uint8Array(12))
  const data=await crypto.subtle.encrypt(args(iv,seq),key,encoder.encode(JSON.stringify(frame)))
  return btoa(String.fromCharCode(...iv,...new Uint8Array(data)))
 },async decode(packet,seq){
  const bytes=Uint8Array.from(atob(packet),b=>b.charCodeAt(0))
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt(args(bytes.subarray(0,12),seq),key,bytes.subarray(12))))
 }}
}
