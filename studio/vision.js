/*
MediaPipe Tasks Vision 0.10.14 and Pose Landmarker Lite (float16, version 1)
Copyright Google LLC and the MediaPipe Authors. Apache License 2.0 (LICENSE.txt).
Unmodified runtime and model from
https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/
https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task
                                 Apache License
                           Version 2.0, January 2004
                        http://www.apache.org/licenses/

   TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION

   1. Definitions.

      "License" shall mean the terms and conditions for use, reproduction,
      and distribution as defined by Sections 1 through 9 of this document.

      "Licensor" shall mean the copyright owner or entity authorized by
      the copyright owner that is granting the License.

      "Legal Entity" shall mean the union of the acting entity and all
      other entities that control, are controlled by, or are under common
      control with that entity. For the purposes of this definition,
      "control" means (i) the power, direct or indirect, to cause the
      direction or management of such entity, whether by contract or
      otherwise, or (ii) ownership of fifty percent (50%) or more of the
      outstanding shares, or (iii) beneficial ownership of such entity.

      "You" (or "Your") shall mean an individual or Legal Entity
      exercising permissions granted by this License.

      "Source" form shall mean the preferred form for making modifications,
      including but not limited to software source code, documentation
      source, and configuration files.

      "Object" form shall mean any form resulting from mechanical
      transformation or translation of a Source form, including but
      not limited to compiled object code, generated documentation,
      and conversions to other media types.

      "Work" shall mean the work of authorship, whether in Source or
      Object form, made available under the License, as indicated by a
      copyright notice that is included in or attached to the work
      (an example is provided in the Appendix below).

      "Derivative Works" shall mean any work, whether in Source or Object
      form, that is based on (or derived from) the Work and for which the
      editorial revisions, annotations, elaborations, or other modifications
      represent, as a whole, an original work of authorship. For the purposes
      of this License, Derivative Works shall not include works that remain
      separable from, or merely link (or bind by name) to the interfaces of,
      the Work and Derivative Works thereof.

      "Contribution" shall mean any work of authorship, including
      the original version of the Work and any modifications or additions
      to that Work or Derivative Works thereof, that is intentionally
      submitted to Licensor for inclusion in the Work by the copyright owner
      or by an individual or Legal Entity authorized to submit on behalf of
      the copyright owner. For the purposes of this definition, "submitted"
      means any form of electronic, verbal, or written communication sent
      to the Licensor or its representatives, including but not limited to
      communication on electronic mailing lists, source code control systems,
      and issue tracking systems that are managed by, or on behalf of, the
      Licensor for the purpose of discussing and improving the Work, but
      excluding communication that is conspicuously marked or otherwise
      designated in writing by the copyright owner as "Not a Contribution."

      "Contributor" shall mean Licensor and any individual or Legal Entity
      on behalf of whom a Contribution has been received by Licensor and
      subsequently incorporated within the Work.

   2. Grant of Copyright License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      copyright license to reproduce, prepare Derivative Works of,
      publicly display, publicly perform, sublicense, and distribute the
      Work and such Derivative Works in Source or Object form.

   3. Grant of Patent License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      (except as stated in this section) patent license to make, have made,
      use, offer to sell, sell, import, and otherwise transfer the Work,
      where such license applies only to those patent claims licensable
      by such Contributor that are necessarily infringed by their
      Contribution(s) alone or by combination of their Contribution(s)
      with the Work to which such Contribution(s) was submitted. If You
      institute patent litigation against any entity (including a
      cross-claim or counterclaim in a lawsuit) alleging that the Work
      or a Contribution incorporated within the Work constitutes direct
      or contributory patent infringement, then any patent licenses
      granted to You under this License for that Work shall terminate
      as of the date such litigation is filed.

   4. Redistribution. You may reproduce and distribute copies of the
      Work or Derivative Works thereof in any medium, with or without
      modifications, and in Source or Object form, provided that You
      meet the following conditions:

      (a) You must give any other recipients of the Work or
          Derivative Works a copy of this License; and

      (b) You must cause any modified files to carry prominent notices
          stating that You changed the files; and

      (c) You must retain, in the Source form of any Derivative Works
          that You distribute, all copyright, patent, trademark, and
          attribution notices from the Source form of the Work,
          excluding those notices that do not pertain to any part of
          the Derivative Works; and

      (d) If the Work includes a "NOTICE" text file as part of its
          distribution, then any Derivative Works that You distribute must
          include a readable copy of the attribution notices contained
          within such NOTICE file, excluding those notices that do not
          pertain to any part of the Derivative Works, in at least one
          of the following places: within a NOTICE text file distributed
          as part of the Derivative Works; within the Source form or
          documentation, if provided along with the Derivative Works; or,
          within a display generated by the Derivative Works, if and
          wherever such third-party notices normally appear. The contents
          of the NOTICE file are for informational purposes only and
          do not modify the License. You may add Your own attribution
          notices within Derivative Works that You distribute, alongside
          or as an addendum to the NOTICE text from the Work, provided
          that such additional attribution notices cannot be construed
          as modifying the License.

      You may add Your own copyright statement to Your modifications and
      may provide additional or different license terms and conditions
      for use, reproduction, or distribution of Your modifications, or
      for any such Derivative Works as a whole, provided Your use,
      reproduction, and distribution of the Work otherwise complies with
      the conditions stated in this License.

   5. Submission of Contributions. Unless You explicitly state otherwise,
      any Contribution intentionally submitted for inclusion in the Work
      by You to the Licensor shall be under the terms and conditions of
      this License, without any additional terms or conditions.
      Notwithstanding the above, nothing herein shall supersede or modify
      the terms of any separate license agreement you may have executed
      with Licensor regarding such Contributions.

   6. Trademarks. This License does not grant permission to use the trade
      names, trademarks, service marks, or product names of the Licensor,
      except as required for reasonable and customary use in describing the
      origin of the Work and reproducing the content of the NOTICE file.

   7. Disclaimer of Warranty. Unless required by applicable law or
      agreed to in writing, Licensor provides the Work (and each
      Contributor provides its Contributions) on an "AS IS" BASIS,
      WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or
      implied, including, without limitation, any warranties or conditions
      of TITLE, NON-INFRINGEMENT, MERCHANTABILITY, or FITNESS FOR A
      PARTICULAR PURPOSE. You are solely responsible for determining the
      appropriateness of using or redistributing the Work and assume any
      risks associated with Your exercise of permissions under this License.

   8. Limitation of Liability. In no event and under no legal theory,
      whether in tort (including negligence), contract, or otherwise,
      unless required by applicable law (such as deliberate and grossly
      negligent acts) or agreed to in writing, shall any Contributor be
      liable to You for damages, including any direct, indirect, special,
      incidental, or consequential damages of any character arising as a
      result of this License or out of the use or inability to use the
      Work (including but not limited to damages for loss of goodwill,
      work stoppage, computer failure or malfunction, or any and all
      other commercial damages or losses), even if such Contributor
      has been advised of the possibility of such damages.

   9. Accepting Warranty or Additional Liability. While redistributing
      the Work or Derivative Works thereof, You may choose to offer,
      and charge a fee for, acceptance of support, warranty, indemnity,
      or other liability obligations and/or rights consistent with this
      License. However, in accepting such obligations, You may act only
      on Your own behalf and on Your sole responsibility, not on behalf
      of any other Contributor, and only if You agree to indemnify,
      defend, and hold each Contributor harmless for any liability
      incurred by, or claims asserted against, such Contributor by reason
      of your accepting any such warranty or additional liability.

   END OF TERMS AND CONDITIONS

   APPENDIX: How to apply the Apache License to your work.

      To apply the Apache License to your work, attach the following
      boilerplate notice, with the fields enclosed by brackets "[]"
      replaced with your own identifying information. (Don't include
      the brackets!)  The text should be enclosed in the appropriate
      comment syntax for the file format. We also recommend that a
      file or class name and description of purpose be included on the
      same "printed page" as the copyright notice for easier
      identification within third-party archives.

   Copyright [yyyy] [name of copyright owner]

   Licensed under the Apache License, Version 2.0 (the "License");
   you may not use this file except in compliance with the License.
   You may obtain a copy of the License at

       http://www.apache.org/licenses/LICENSE-2.0

   Unless required by applicable law or agreed to in writing, software
   distributed under the License is distributed on an "AS IS" BASIS,
   WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   See the License for the specific language governing permissions and
   limitations under the License.

===========================================================================
For files under tasks/cc/text/language_detector/custom_ops/utils/utf/
===========================================================================
/*
 * The authors of this software are Rob Pike and Ken Thompson.
 *              Copyright (c) 2002 by Lucent Technologies.
 * Permission to use, copy, modify, and distribute this software for any
 * purpose without fee is hereby granted, provided that this entire notice
 * is included in all copies of any software which is or includes a copy
 * or modification of this software and in all copies of the supporting
 * documentation for such software.
 * THIS SOFTWARE IS BEING PROVIDED "AS IS", WITHOUT ANY EXPRESS OR IMPLIED
 * WARRANTY.  IN PARTICULAR, NEITHER THE AUTHORS NOR LUCENT TECHNOLOGIES MAKE ANY
 * REPRESENTATION OR WARRANTY OF ANY KIND CONCERNING THE MERCHANTABILITY
 * OF THIS SOFTWARE OR ITS FITNESS FOR ANY PARTICULAR PURPOSE.
 * /

*/
(()=>{
const assetRoot=new URL('vision/',document.currentScript.src)
async function makeDetector(mode='VIDEO',numPoses=1){
 const url=name=>new URL(name,assetRoot).href
 const {PoseLandmarker}=await import(url('vision_bundle.js'))
 return PoseLandmarker.createFromOptions({
  wasmLoaderPath:url('vision_wasm_internal.js'),
  wasmBinaryPath:url('vision_wasm_internal.wasm')
 },{
  baseOptions:{modelAssetPath:url('pose_landmarker_lite.task'),delegate:'CPU'},
  runningMode:mode,numPoses,minPoseDetectionConfidence:.5,minPosePresenceConfidence:.5,minTrackingConfidence:.55
 })
}
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
// Infer a likely setup from one person's posture. No biometric identification
// or equipment recognition is attempted. All thresholds use torso lengths.
window.createCaptureDetector=()=>makeDetector('VIDEO',2);
window.createFitnessPresence=function(switchable=false){
 let recent=[],anchors=[],held=false,gripAt=-Infinity,seenAt=-Infinity,legsAt=-Infinity
 function reset(){recent=[];anchors=[];held=false;gripAt=seenAt=legsAt=-Infinity}
 function release(){anchors=[];held=false;gripAt=-Infinity}
 function update(p,W,H,t){
   const visible=(i,min=.35)=>p?.[i]&&p[i].visibility>=min&&p[i].x>=0&&p[i].x<=1&&p[i].y>=0&&p[i].y<=1
   const confidence=([11,12,23,24].reduce((v,i)=>v+(visible(i)?p[i].visibility:0),0))/4
   let seated=false
   const result=(state,extra={})=>({state,seated,confidence,t,landmarks:p||null,aspect:W/H,handsUp:false,...extra})
   if(t<seenAt||t-seenAt>(switchable&&held?1.6:.65))reset()
   if(![11,12].some(i=>visible(i,.45))&&!visible(0,.65))return result('empty')
   const pair=(i,key)=>.5*(p[i][key]+p[i+1][key])
   const sx=pair(11,'x')*W,sy=pair(11,'y')*H,hx=pair(23,'x')*W,hy=pair(23,'y')*H
   const scale=Math.hypot(hx-sx,hy-sy)
   // Cropped standing visitors can raise a hand without showing their legs.
   const upper=[11,12].every(i=>visible(i,.45))
   const raised=upper&&hy>sy&&[15,16].some(i=>visible(i,.48)&&p[i].y*H<sy-Math.max(.035*H,.14*scale))
   const standing=()=>result(raised?'hands':'person')
   if(!upper||![23,24].every(i=>visible(i,.43))||scale<.095*H||hy-sy<.08*scale){
     if(hy<sy)release()
     return standing()
   }
   seenAt=t
   const legs=[25,26,27,28].every(i=>visible(i,.33))
   const leaning=Math.abs(hx-sx)/scale
   // A gesture needs both wrists significantly above shoulder height.
   // A one-handed wave can still light the setup indicator.
   const bothHigh=raised&&leaning<.35&&[15,16].every(i=>
     visible(i,.5)&&p[i].y*H<sy-.38*scale)
   const knees=[25,26].every(i=>visible(i,.4))
   const upright=bothHigh&&(knees?(pair(25,'y')*H-hy)>.56*scale:!held)
   if(upright){release();return result('hands',{handsUp:true})}
   if(!legs){
     if(t-legsAt>.6)release()
     return standing()
   }
   legsAt=t
   const kx=pair(25,'x')*W,ky=pair(25,'y')*H,ax=pair(27,'x')*W,ay=pair(27,'y')*H
   const kneeDown=(ky-hy)/scale,ankleDown=(ay-hy)/scale
   const aSpread=(p[27].x-p[28].x)*W/scale,kSpread=(p[25].x-p[26].x)*W/scale
   const fwd=Math.abs(kx-hx)/scale,reach=Math.abs(ax-hx)/scale
   const seat=kneeDown<.53&&ankleDown<1.48&&(fwd>.20||reach>.22||leaning>.23)
   const wrists=[15,16].map(i=>({x:p[i].x*W,y:p[i].y*H,valid:visible(i,.32)}))
   recent=recent.filter(v=>t-v.t<=.7)
   recent.push({t,hx,hy,aSpread,kSpread,wrists})
   if(!seat){
     release()
     if(raised)return result('hands')
     const moving=recent.some(v=>t-v.t>=.18&&(
       (Math.abs(hx-v.hx)>.13*scale&&Math.abs(hy-v.hy)<.5*scale)||
       Math.abs(aSpread-v.aSpread)>.36||Math.abs(kSpread-v.kSpread)>.3))
     return result(moving&&kneeDown>.46&&ankleDown>.93?'walking':'person')
   }
   seated=true
   if(!switchable&&chair)return result("ready")
   // At an oblique view the far wrist is frequently assigned to the seat.
   // Look for at least one persistent upper hand anchor, allowing a brief
   // occlusion only when the seated pose itself is still well observed.
   const stable=[]
   let high=false,low=0
   for(let i=0;i<2;i++){
     const {x,y,valid}=wrists[i]
     const up=valid&&y<sy+.17*scale&&hy-y>.57*scale&&hy-y<1.7*scale
     if(valid&&y>sy+.24*scale)low++
     if(!up){anchors[i]=null;continue}
     high=true
     let a=anchors[i]
     if(!a||Math.hypot(x-a.x,y-a.y)>.23*scale)a=anchors[i]={t,x,y}
     if(t-a.t>=.34)stable.push(i)
   }
   const likely=leaning>.25||kneeDown<-.34||ankleDown<.49
   // During an exit the torso and a previously fixed wrist travel together.
   // Suppress the grace interval when positive evidence indicates a release.
   const leaving=recent.some(v=>{
     const dt=t-v.t, travel=hx-v.hx
     if(dt>.55||dt<.1)return false
     if(Math.abs(travel)>.93*scale)return true
     if(kneeDown<.03||ankleDown<.59||Math.abs(travel)<.36*scale)return false
     return wrists.some(({valid,x},i)=>{
       const before=v.wrists[i]
       return valid&&before.valid&&before.y<v.hy-.65*scale&&
         Math.sign(travel)*(x-before.x)>.78*scale
     })
   })
   if(leaving){release();return result('seated')}
   if(stable.length&&likely){
     held=true;gripAt=t
   }
   if(held&&(low===2||t-gripAt>(high ? 1.05 : .25)))release()
   if(held)return result('ready',{gripVisible:stable.length>0})
   return result((high||raised)?'hands':'seated')
 }
 return {update,reset}
}

// A guide or independent coach gets one body. Shared observation has a
// separate, explicitly confirmed assignment on every segment.
window.createSceneDetector30=()=>makeDetector('VIDEO',3)
function createPairLanes(){
 let last,soloAfter
 // Remote coach invitations are standalone and never load shared-room code.
 let scene30
 const shared=()=>scene30??=window.VP3Scene30.tracker()
 const reset=()=>{last=soloAfter=-Infinity}
 reset()
 function candidate(a,w,t,aspect){
  if(a?.length!==33||w?.length!==33)return
  const ids=[11,12,23,24]
  const visible=i=>a[i]?.visibility??0
  if(!ids.every(i=>visible(i)>=.24&&a[i].x>=0&&a[i].x<=1&&a[i].y>=0&&a[i].y<=1&&
    [w[i]?.x,w[i]?.y,w[i]?.z].every(Number.isFinite)))return
  if(Math.max(visible(11),visible(12))<.4||Math.max(visible(23),visible(24))<.4)return
  const mean=k=>ids.reduce((s,i)=>s+a[i][k],0)/4
  const dx=(i,j)=>a[i].x-a[j].x
  const size=Math.max(Math.abs(dx(11,12)),Math.abs(dx(23,24)),
    Math.hypot(dx(11,23),(a[11].y-a[23].y)/aspect),Math.hypot(dx(12,24),(a[12].y-a[24].y)/aspect))
  if(size*aspect<.044)return
  const confidence=ids.reduce((s,i)=>s+visible(i),0)/4
  return {x:mean('x'),y:mean('y'),size,t,view:{t,state:'person',landmarks:a,world:w,aspect,confidence}}
 }
 function update(result,t,aspect,single){
  if(t<last||t-last>1.4)reset()
  last=t
  const poses=result.landmarks.map((a,i)=>candidate(a,result.worldLandmarks?.[i],t,aspect))
   .filter(Boolean).sort((a,b)=>a.x-b.x)
  const out=[null,null]
  if(single){
   // An instructional clip supplies the other mesh. Never pick a user
   // by detection order, even if only one of two detections is confident.

   // A missed second detection for a frame is common after overlap.
   if(result.landmarks.length>1)soloAfter=t+.4
   if(t<soloAfter)return {out,uncertain:true}
   if(poses.length===1)out[0]=poses[0].view
   return {out}
  }
  return shared().update(result,t,aspect)
 }
 return {update,reset,assign30:swap=>shared().reset(swap)}
}

// Keep camera reservations local to this page. A browser can grant two
// streams for the same webcam, including a default and an explicit request.
const cameras=new Set()
const duplicate='Choose a different camera for each person.'
function taken(current,primary){
 if(primary&&[current.request,current.id].includes(primary))return true
 for(const other of cameras){
  if(other===current)continue
  if(current.request===other.request)return true
  if([current.request,current.id].some(id=>id&&(id===other.id||id===other.request)))return true
 }
 return false
}

window.createCoreTracker=function(options){return createTracker(options,false)}
window.createPairTracker=function(options){return createTracker(options,true)}
window.createSoloPoseTracker=function({canvas,onView=()=>{},onStatus,device=()=>'',primary=()=>''}){
 return createTracker({canvas,onStatus,device,primary,single:()=>true,onPair:(view,_,t)=>onView(view,t)},true,true)
}
function createTracker({canvas,onPose=()=>{},onStatus=()=>{},onPresence=()=>{},onFrame=()=>{},onBeforeClose=()=>{},onClassify,
 onPair=()=>{},single=()=>false,workoutPair=()=>false,workoutReady=workoutPair,workoutSolo=()=>false,
 onCoach=()=>{},device,primary=()=>''},pair,independent=false){
 let camera=null,cancelPlayback=null,batch=null,unsubscribeMotion=null
 const reserved=[]
 const lanes=createPairLanes()
 let pairModel=null
 const gate=pair?lanes:window.createFitnessPresence(!!onClassify)
 const prompt=pair?null:{
   empty:'Waiting for you to enter the camera view.',
   person:'Person in view. Keep your whole body in the picture.',
   walking:'Walking detected. Take your time getting seated.',
   hands:chair?'Keep hips and feet in view.':'Hand raised. Waiting for a steady seated grip.',
   seated:chair?'Show both legs and shoulders.':'Seated. Hold the bar with your hips, knees and feet in view.',
   ready:'Show both legs, shoulders and hips from the side.'
 }
 const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true})
 function reset(){gate.reset();if(!pair)lanes.reset()}
 const api={direction:'auto',start,stop,reset,assign30:lanes.assign30,resetOrigin:()=>center(),resetPresence(){reset();center()},recenter(){center(true)},get video(){return video},get running(){return !!video},get multiple(){return !!batch},get deviceId(){return camera?.id||camera?.request||''},get source31(){return camera?.request||camera?.id||''}}
 let ready,video,url,id=0,raf=0,state='',origin=null,previous=null,side=0,lastDirection=null,lastTime=-1
 let manualOrigin=false,trackedAt=-Infinity
 function center(manual=false){
   manualOrigin=manual;origin=null;previous=null;side=0;trackedAt=-Infinity
 }
 function status(text,key){if(state!==text){state=text;onStatus(text,key)}}
 function clean(){
   ++id;clearTimeout(raf);api.replaceCamera=null
   if(unsubscribeMotion){
    const release=unsubscribeMotion;unsubscribeMotion=null
    try{release()}catch(e){console.warn('Phone motion close',e)}
   }
   if(cancelPlayback){cancelPlayback();cancelPlayback=null}
   if(camera){cameras.delete(camera);camera=null}
   for(const item of reserved.splice(0))cameras.delete(item)
   if(pairModel){
    try{pairModel.close?.()}catch(e){console.warn('Pair detector close',e)}
    pairModel=null
   }
   if(video?.srcObject)try{onBeforeClose()}catch(e){console.warn('Close recorder',e)}
   if(video){video.onerror=video.onended=video.onseeked=video.onloadedmetadata=video.onloadeddata=video.oncanplay=null;video.pause();video.srcObject?.getTracks().forEach(track=>{track.onended=null;track.stop()});video.srcObject=null;video.removeAttribute('src');video.load();video=null}
   if(batch){try{batch.close()}catch(e){console.warn('Closing angles',e)}batch=null}
   if(url){URL.revokeObjectURL(url);url=null}
   if(canvas.id==='preview')window.fitnessFusion?.overlay?.(ctx,null)
   ctx.clearRect(0,0,canvas.width,canvas.height);api.resetPresence();if(!pair)onPose(null)
 }
 function stop(){clean();status('Camera and video off','stopped')}
 function fail(reason){clean();status(reason,'error')}
 async function start(file){
   clean();const run=id
   // Detector capacity and canvas dimensions stay fixed for the session,
   // including a live coach joining a workout that is already recording.
   batch=!pair&&!file&&onClassify?window.fitnessFusion?.claim():null
   let motion=false
   let dual=pair||!!batch||!!workoutReady()||(!file&&canvas.id==='preview')
   let monitor32=window.Calibration32?.monitor()
   api.quality32=null
   const oneOnly='Phone motion supports one person. Disconnect other angles and switch off live coach tracking.'
   let paired=pair,isolated=false
   status('Preparing local pose tracking…','loading')
   let v=video=document.createElement('video')
   v.muted=v.playsInline=true;v.autoplay=!file;v.setAttribute('playsinline','')
   let phase='camera'
   const incompatible='Video format unavailable. Try MP4 (H.264) or WebM.'
   try{
     if(file){
       phase='file';v.preload='auto';v.src=url=URL.createObjectURL(file)
       v.onerror=()=>{if(id===run)fail(incompatible)}
     }else{

       const selected=independent?device():''
       const videoConstraints=independent?
         {...(selected?{deviceId:{exact:selected}}:{facingMode:'user'}),width:{ideal:640},height:{ideal:360},frameRate:{ideal:15}}:
         trackingCamera().video
       camera={request:batch?.main.requested||videoConstraints.deviceId?.exact||'',id:'',track:null}
       motion=camera.request==='vp3-phone-pose-17'
       if(motion){
        if(pair||batch||workoutPair()||workoutSolo()){fail(oneOnly);return false}
        if(!window.phoneMotion17?.listen){fail('Pair the phone again to start motion tracking.');return false}
        dual=false
       }
       if(taken(camera,primary())){fail(duplicate);return false}
       cameras.add(camera)
       if(!motion){
       if(!navigator.mediaDevices?.getUserMedia){fail('Camera unavailable here. Use localhost or HTTPS, or select a video.');return false}
       const phone=window.fitnessPhone17
       const main=canvas.id==='preview'||canvas.id==='pairFeed'||canvas.id==='labFeed31'?window.mainCamera173:null
       const stream=batch?.main.stream||(main?await main.acquire(camera.request,videoConstraints):phone&&camera.request===phone.id?phone.stream():await navigator.mediaDevices.getUserMedia({video:videoConstraints,audio:false}))
       if(run!==id){stream.getTracks().forEach(t=>t.stop());return false}
       const track=stream.getVideoTracks()[0]
       if(!track){stream.getTracks().forEach(t=>t.stop());fail('No video track available.');return false}
       if(Array.from(cameras).some(c=>c!==camera&&c.track===track)){fail(duplicate);return false}
       v.srcObject=stream
       camera.track=track;camera.id=track.getSettings?.()?.deviceId||''
       if(taken(camera,primary())){fail(duplicate);return false}
       track.onended=()=>{if(run===id)fail('Camera disconnected.')}
       if(batch)for(const s of batch.others){
        const item={id:s.id||'',request:s.requested||'',track:s.track}
        if(taken(item,primary())){fail(duplicate);return false}
        reserved.push(item);cameras.add(item)
       }
     }
     }
     phase='model'
     let model
     if(!motion&&dual){
       model=(independent||batch)?await makeDetector('VIDEO',2):await window.createSceneDetector30()
       if(run!==id){model.close?.();return false}
       pairModel=model
     }else if(!motion){
       if(!ready)ready=makeDetector().catch(e=>{ready=null;throw e})
       model=await ready
       if(run!==id)return false
     }
     if(batch){
      await batch.prepare(makeDetector,v)
      if(run!==id)return false
     }
     phase=file?'file':'camera'
     let last=-1,stamp=0,capture30,used30
     if(!file&&dual&&!batch&&!independent&&v.requestVideoFrameCallback){
      const clock=(_,info)=>{
       if(run!==id)return
       if((pair||workoutPair())&&window.PairInput31){
        const phone=camera?.request===window.fitnessPhone17?.id?window.fitnessPhone17:null
        try{
         capture30=PairInput31.capture(v,info,phone,960,capture30?.canvas)
         if(capture30)window.pair30?.light(api,capture30)
        }catch{capture30=null}
       }
       v.requestVideoFrameCallback(clock)
      }
      v.requestVideoFrameCallback(clock)
     }
     const detectorStart=Math.max(performance.now(),lastTime+1000)
     const promptPair=guided=>guided?'Stand in view. Only one person should be visible.':'Stand side by side in view.'
     status(pair?promptPair(single()):'Looking for a person…','lost')
     function detect(t,synced,packet){
         if(run!==id)return
         stamp=performance.now();last=t
         const shot31=capture30&&capture30!==used30&&performance.now()/1000-capture30.arrival<.3?capture30:null
         const image=synced?.[0].canvas||shot31?.canvas||v
         const W=motion?Math.round(640*Math.min(1,packet.aspect)):synced?image.width:Math.min(dual&&!independent?960:640,v.videoWidth)
         const H=motion?Math.round(W/packet.aspect):synced?image.height:Math.round(W*v.videoHeight/v.videoWidth)
         if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H}
         let result
         if(motion){
           ctx.fillStyle='#101b24';ctx.fillRect(0,0,W,H)
           result={landmarks:[packet.landmarks],worldLandmarks:[packet.world]}
         }else try{
           ctx.drawImage(image,0,0,W,H)
           // Filter motion at the media cadence, independent of seek latency.
           lastTime=Math.max(lastTime+1,detectorStart+1000*t)
           result=model.detectForVideo(canvas,lastTime)
         }
         catch(e){console.warn('Pose tracking',e);fail('Tracking failed. Check WebGL support and try again.');return}
         const quality32=monitor32?.(canvas,t,motion)
         api.quality32=quality32
         let p=result.landmarks[0],w=result.worldLandmarks[0],coach,previewLeft,ambiguous=false
         if(dual){
           if(!pair&&workoutReady()){
            const people=result.landmarks.length
            const visible=people===1&&[11,12,23,24].every(i=>window.VP3Scene30.visible(result.landmarks[0]?.[i],.35))
            window.recordingPresence30?.(visible?1:people>1?people:0)
           }
           try{
             // Before handoff use MediaPipe's first pose, including a solo
             // participant centered in either half of the camera image.
             const solo=!pair&&!!workoutSolo()
             const enabled=pair||(!solo&&!!workoutPair())
             if(enabled!==paired||solo!==isolated){api.resetPresence();paired=enabled;isolated=solo}
             if(paired||isolated){
              const guided=isolated||!!single()
              const measured=guided?lanes.update(result,t,W/H,guided):null
              const at=shot31||{arrival:performance.now()/1000,unsynced:true}
              used30=capture30
              const observation=guided?measured:window.pair30.frame(api,ctx,result,measured,t,at)
              const {out:[left,right]}=observation
              // A short second-view recovery may draw a skeleton but cannot earn personal credit.
              const uncertain=observation.uncertain||observation.rescue32||observation.blocked
              if(quality32)quality32.pairIssue=observation.issue32
              if(run!==id)return
              if(pair){
               if(left&&left.source31!=='side')draw(left.landmarks,W,H,independent?'#ffbe4f':'#3de2c9')
               if(right&&right.source31!=='side')draw(right.landmarks,W,H,'#ffbe4f')
               onPair(left,right,t,!guided&&!!uncertain)
               if(run!==id)return
               if(uncertain)status(guided?'Only one person should be in view.':'Check the camera picture and confirm both people.','uncertain')
               else if(guided&&left)status('One person in view.','active')
               else if(left&&right)status('Both people in view.','active')
               else if(left||right)status(left?'Left in view. Waiting for right.':'Right in view. Waiting for left.','partial')
               else status(promptPair(guided),'lost')
               return
              }
              // Only the confirmed owner's track drives setup, classification,
              // recording and credit. Never substitute a coach if it drops.
              p=uncertain?null:left?.landmarks;w=uncertain?null:left?.world;coach=right;ambiguous=!!uncertain
              if(!isolated){
               // Keep the current main image available to the display alone.
               // Neither presence, classification nor recording receives it.
               if(ambiguous)previewLeft=left||null
               onCoach(right,t,ambiguous,previewLeft)
              }
              if(run!==id)return
             }else if((workoutReady()||canvas.id==='preview')&&result.landmarks.length>1){
              // A coach may still be visible after switching back to solo.
              // Never replace the member with the detector's first result.
              p=w=null;ambiguous=true
             }
           }catch(e){console.warn('Pair tracking',e);fail('Two-person preview failed. Restart tracking.');return}
         }
         let fused
         if(batch){
          // One user's perspectives must never incorporate the coach's
          // camera lane or allow a second person to replace a lost user.
          if(!paired&&result.landmarks.length>1){p=w=null;ambiguous=true}
          fused=batch.process(p&&w?{landmarks:p,world:w,aspect:W/H}:null,synced,model,last,paired||ambiguous)
          if(fused){p=fused.landmarks;w=fused.world}
         }
         const view=gate.update(p,W,H,last)
         view.quality32=quality32
         view.people32=result.landmarks.length
         view.ambiguous32=ambiguous
         view.source32=fused?'multi':motion||camera?.request&&camera.request===window.fitnessPhone17?.id?'phone':'camera'
         if(quality32&&paired&&window.Calibration32){
          const issue=result.landmarks.length!==2?'Show exactly two people in the main view.':
           result.landmarks.map(p=>Calibration32.body(p,'torso',W/H)).find(Boolean)
          quality32.pairIssue??=issue
         }
         if(motion)view.phoneMotion=true
         if(fused)view.fusion=fused.fusion
         if(onClassify){
          let station
          try{
           const sample={...view,world:w}
           station=onClassify(canvas,sample,W,H)
           view.pauseStation18=!!sample.pauseStation18
          }
          catch(e){console.warn(e);fail('Could not read the room. Check your map and try again.');return}
          view.station=station
          if(station==='free'){
           if(view.state==='ready')view.state='seated'
          }else view.state=view.pauseStation18?'seated':'ready'
         }
         if(view.state!=='ready'&&last-trackedAt>.65)center()
         const pose=view.state==='ready'&&p&&w&&measure(p,w,W,H,last,view.station==='chair')
         if(pose)trackedAt=last
         if(pose&&fused)pose.fusion=fused.fusion
         const report=view.state==='ready'&&!pose?{...view,state:'seated'}:view
         // Expose undecorated pixels before adding the landmark preview.
         try{onFrame(motion?null:canvas,report,pose||null)}
         catch(e){
           console.warn('Preview analysis',e)
           fail('Preview analysis failed. Restart tracking to try again.')
           return
         }
         if(run!==id)return
         if(p&&coach?.source31!=='side')draw(p,W,H,paired||isolated?'#3de2c9':null)
         if(previewLeft&&previewLeft.source31!=='side')draw(previewLeft.landmarks,W,H,'#3de2c9')
         if(coach&&coach.source31!=='side')draw(coach.landmarks,W,H,'#ffbe4f')
         if(canvas.id==='preview')window.fitnessFusion?.overlay?.(ctx,p,fused?.fusion)
         onPresence({...report,world:w})
         if(run!==id)return
         if(pose){
           status(view.station==='chair'?'Incline chair · Tracking':'Tracking · '+(side>0?'facing right':'facing left'),'active')
           onPose(pose)
         }else{
           previous=null
           status(ambiguous?(!paired?'Only one person should be visible in your camera.':'Check the camera picture and confirm both people.'):view.pauseStation18?'Station locked · Timing paused until tracking resumes.':view.station==='chair'?'Seated preview · Show both knees and feet.':view.station==='free'&&view.state!=='empty'?'Free movement · Keep shoulders and hips visible.':prompt[view.state],'lost')
           onPose(null)
         }
         if(batch&&run===id)batch.sample(view,pose)
     }
     if(motion){
       // Treat the phone's elapsed times as the sample clock. Keep network
       // arrivals separate, so delayed or repeated packets earn no time.
       let received=performance.now(),base,source=-Infinity,stale=false,aspect=4/3
       const valid=pts=>Array.isArray(pts)&&pts.length===33&&pts.every(p=>
         p&&[p.x,p.y,p.z,p.visibility].every(v=>Number.isFinite(v)&&Math.abs(v)<100)
         &&p.visibility>=0&&p.visibility<=1)
       function offer(packet){
         if(run!==id)return
         try{
           if(workoutPair()||workoutSolo()){fail(oneOnly);return}
           if(!packet||!Number.isFinite(packet.t)||packet.t<0||
              !Number.isFinite(packet.aspect)||packet.aspect<.26||packet.aspect>4||
              (packet.landmarks!==null&&!valid(packet.landmarks))||
              (packet.world!==null&&!valid(packet.world)))return
           if(packet.t<=source)return
           const now=performance.now()
           if(base===undefined)base=packet.t
           else if(stale||now-received>1100){
             // Reset temporal filters after a gap, and do not backfill it.
             api.resetPresence()
             base=packet.t-(last+(now-received)/1000)
           }
           source=packet.t;aspect=packet.aspect;received=now;stale=false
           detect(Math.max(source-base,last+.0001),null,packet)
         }catch(e){
           console.warn('Phone pose tracking',e)
           if(run===id)fail('Could not read the phone motion. Pair your phone again.')
         }
       }
       function check(){
         if(run!==id)return
         const age=performance.now()-received
         if(age>10000){fail('Phone motion timed out. Check the connection and restart.');return}
         if(age>1100&&!stale){
           stale=true
           if(last>=0){
            // One empty frame releases the displayed pose without generating
            // a sequence of synthetic observations while waiting.
            try{detect(last+.001,null,{aspect,landmarks:null,world:null})}
            catch(e){if(run===id)fail('Phone tracking paused. Restart tracking.');return}
            if(run!==id)return
           }
           status('Phone paused. Waiting for fresh motion.','lost')
         }
         if(run===id)raf=setTimeout(check,250)
       }
       let off
       try{
         off=window.phoneMotion17.listen(offer,()=>{if(run===id)fail('Phone disconnected. Reconnect to continue.')})
       }catch(e){if(run===id)fail('Pair your phone and start motion tracking again.');return false}
       if(run!==id){off?.();return false}
       if(typeof off!=='function'){fail('Phone motion unavailable. Reconnect your phone.');return false}
       unsubscribeMotion=off
       check();return true
     }
     if(file&&v.readyState<1){
       await new Promise((resolve,reject)=>{
         function finish(event){
           clearTimeout(timer)
           v.onloadedmetadata=null
           v.removeEventListener('error',finish)
           v.removeEventListener('emptied',finish)
           if(event?.type==='loadedmetadata'||run!==id)resolve()
           else reject(new Error(incompatible))
         }
         const timer=setTimeout(finish,15000)
         v.onloadedmetadata=finish
         v.addEventListener('error',finish)
         v.addEventListener('emptied',finish)
       })
       if(run!==id)return false
     }
     if(file&&Number.isFinite(v.duration)&&v.duration>0){
       // Decode at a fixed media cadence. Seeking trades wall time for
       // repeatable observations when drawing the 3D mesh is expensive.
       let sample=0
       function advance(){
         if(run!==id)return
         const t=sample++/8
         if(t>=v.duration){clean();status('Video complete','stopped');return}
         // A decoder can stall at a malformed seek or return a seeked
         // event before the pixels are ready. Wait for that same frame.
         function read(){
           if(run!==id||v.seeking||v.readyState<2||!v.videoWidth)return
           clearTimeout(raf)
           v.onseeked=v.onloadeddata=v.oncanplay=null
           detect(t)
           if(run===id)raf=setTimeout(advance,0)
         }
         v.onseeked=v.onloadeddata=v.oncanplay=read
         raf=setTimeout(()=>{if(run===id)fail('Video decoding stalled. Try a local MP4 or WebM copy.')},12000)
         try{v.currentTime=Math.max(0,Math.min(t+.001,v.duration-.0001))}
         catch(e){fail(incompatible)}
       }
       advance();return true
     }
     v.onended=()=>{if(run===id){clean();status('Video complete','stopped')}}
     if(independent||batch||canvas.id==='preview'){
       // A second capture card may open but never deliver a first frame.
       const cancelled=new Promise(resolve=>{cancelPlayback=resolve})
       raf=setTimeout(()=>{if(run===id)fail('No video arrived. Check the camera or capture card.')},12000)
       await Promise.race([v.play(),cancelled])
       if(run!==id)return false
       cancelPlayback=null;clearTimeout(raf)
     }else await v.play()
     if(run!==id)return false
     let sourceTime=-1,firstFrame,waiting=false
     const opened=performance.now()
     // The incoming video has already produced a frame. Hand it to this
     // detector without restarting its clock, session, or guide.
     if(!file&&!batch&&!motion&&!pair&&canvas.id==='preview'){
       if(!workoutReady())api.replaceCamera=(next,request)=>{
         if(run!==id||video!==v||!camera||next.readyState<2||!next.videoWidth)return false
         const track=next.srcObject?.getVideoTracks()[0]
         if(!track||track.readyState!=='live')return false
         const old=v,prior=camera
         const incoming={request,id:track.getSettings?.().deviceId||'',track}
         cameras.delete(prior)
         if(taken(incoming,primary())){cameras.add(prior);throw Error(duplicate)}
         cameras.add(incoming);camera=incoming
         old.onended=null;prior.track.onended=null
         v=video=next
         const lost=()=>{if(run===id&&camera===incoming)fail('Camera disconnected.')}
         track.onended=lost;v.onended=lost
         sourceTime=-1;stamp=0;waiting=false
         api.resetPresence();state='';monitor32=window.Calibration32?.monitor();capture30=used30=null
         ctx.clearRect(0,0,canvas.width,canvas.height)
         old.pause();old.srcObject.getTracks().forEach(t=>t.stop());old.srcObject=null
         return true
       }
       window.mainCamera173?.ready()
     }
     function loop(){
       if(run!==id)return
       const now=performance.now()
       // A camera's media clock can reset after interruption. Only emit
       // fresh frames and use a monotonic timebase for engagement intervals.
       // Two independent inputs share the main thread. Limit their combined
       // load and never queue stale video frames behind inference.
       const interval=batch?85:independent?84:cameras.size>1?68:52
       if(batch){
        if(!batch.available()){fail('Main view disconnected. Reopen camera previews.');return}
        if(now-stamp>=interval-2){
         const frames=batch.next(now)
         if(frames){
          if(firstFrame===undefined)firstFrame=frames[0].time
          try{detect((frames[0].time-firstFrame)/1000,frames)}
          catch(e){console.warn('Camera alignment stopped',e);fail('Camera alignment failed. Retry with a clear view of one person.');return}
         }else if(now-(firstFrame===undefined?opened:stamp)>10000){
          fail('No main camera frames. Check the connection and restart.');return
         }
        }
        if(run===id)raf=setTimeout(loop,Math.max(12,interval-(performance.now()-stamp)))
        return
       }
       const pairImage31=(pair||workoutPair())&&capture30
       const media31=pairImage31?capture30.media:v.currentTime
       if(v.readyState>=2&&v.videoWidth&&!v.paused&&media31!==sourceTime&&now-stamp>=interval-2){
         waiting=false;sourceTime=media31
         if(firstFrame===undefined)firstFrame=now
         detect(file?sourceTime:(now-firstFrame)/1000)
       }else if((pair||canvas.id==='preview')&&now-(firstFrame===undefined?opened:stamp)>1000){
         if(now-(firstFrame===undefined?opened:stamp)>10000){fail('Camera stopped sending video. Check the connection and restart.');return}
         if(independent&&!waiting&&firstFrame!==undefined){
          waiting=true
          try{onPair(null,null,(now-firstFrame)/1000)}catch{fail('Preview interrupted. Restart this camera.');return}
          if(run===id)status('Camera paused. Waiting for video.','lost')
         }
       }
       if(run===id)raf=setTimeout(loop,Math.max(8,interval-(performance.now()-stamp)))
     }
     loop();return true
   }catch(e){
     if(id===run){
       const reason=['NotReadableError','AbortError','TrackStartError'].includes(e?.name)
         ?'Camera busy. Close other capture apps or use a different input.'
         :['NotFoundError','OverconstrainedError'].includes(e?.name)
          ?'Selected camera unavailable. Reconnect it or select a different input.'
          :'Camera unavailable. Check permission or choose another input.'
       fail(phase==='file'?incompatible:phase==='camera'?reason:'Pose model unavailable. Use an up-to-date browser with WebGL and WebAssembly.')
     }
     return false
   }
 }
 function draw(p,W,H,color){
   ctx.save();ctx.lineWidth=3;ctx.lineCap='round'
   for(const chain of [[11,12,24,23,11],[15,13,11,23,25,27,31],[16,14,12,24,26,28,32]]){
     ctx.strokeStyle=color||(chain[0]===15?'#3de2c9':chain[0]===16?'#ffbe4f':'#fafafa')
     for(let i=1;i<chain.length;i++){
       const a=p[chain[i-1]],b=p[chain[i]]
       ctx.globalAlpha=Math.max(.12,Math.min(a.visibility,b.visibility))
       ctx.beginPath();ctx.moveTo(a.x*W,a.y*H);ctx.lineTo(b.x*W,b.y*H);ctx.stroke()
     }
   }
   ctx.restore()
 }
 function measure(p,w,W,H,t,seat=false){
   const ids=[11,12,23,24,25,26,27,28]
   if(ids.some(i=>!p[i]||!w[i]||p[i].visibility<(seat?.43:.33)||p[i].x<0||p[i].x>1||p[i].y<0||p[i].y>1))return null
   const avg=(i,k)=>.5*(p[i][k]+p[i+1][k]),hip=avg(23,'x'),dx=(hip-avg(11,'x'))*W,dy=(avg(23,'y')-avg(11,'y'))*H,scale=Math.hypot(dx,dy)
   if(scale<.095*H||dy<.08*scale)return null
   const dir=api.direction
   if(dir!==lastDirection){center();lastDirection=dir}
   const feet=(avg(25,'x')-hip)*W
   if(!side){
     const direction=feet+.55*dx+.3*(avg(27,'x')-hip)*W
     side=dir==='left'?-1:dir==='right'?1:Math.abs(direction)>.14*scale?Math.sign(direction):0
   }
   // In a head-on chair view both knees project under the hips. Depth
   // supplies the forward axis and the bar-facing gate does not apply.
   const frontal=seat&&Math.abs(feet)<.21*scale&&Math.abs(w[11].x-w[12].x)>Math.abs(w[11].z-w[12].z)
   if(seat&&!side)side=1
   if(!side||!seat&&feet*side<-.15*scale)return null
   const alpha=previous?clamp(1-Math.exp(-Math.max(.001,t-previous.t)/.083),.12,.94):1
   const mix=(old,v)=>old===undefined?v:old*(1-alpha)+v*alpha
   // Plane angles from the camera image, blended with MediaPipe's estimated depth for oblique views.
   const yaw=clamp(Math.atan2(w[11].x-w[12].x,Math.abs(w[11].z-w[12].z)+.001),-1.1,1.1)
   function angle(i,j){
     const x=side*(p[j].x-p[i].x)*W,y=(p[i].y-p[j].y)*H
     const forward=side*(w[j].x-w[i].x)*Math.cos(yaw)-(w[j].z-w[i].z)*Math.sin(yaw)
     const rise=w[i].y-w[j].y
     if(frontal){
       const z=(w[i].z-w[j].z)*Math.sign(w[11].x-w[12].x||1)
       return Math.atan2(.65*y+.35*scale*rise/.48,scale*z/.48)
     }
     return Math.atan2(.65*y+.35*scale*rise/.48,.65*x+.35*scale*forward/.48)
   }
   function leg(k,i){
     let a=angle(i,i+2),b=angle(i+2,i+4)
     if(b>2)b-=Math.PI*2
     let thigh=mix(previous?.[k].thigh,clamp(a,-1.5,2.1))
     let shin=mix(previous?.[k].shin,clamp(b,-2.7,thigh))
     return {thigh,shin:clamp(shin,thigh-2.7,thigh)}
   }
   const left=leg('left',23),right=leg('right',24)
   if(Math.max(left.thigh,right.thigh)<-1.1)return null
   // The first grip may occur at the edge of a roll. Estimate neutral
   // position across the first few seconds and correct drift slowly.
   // Explicit recentering fixes the origin instead.
   if(origin===null)origin={x:hip,scale,t,last:t}
   else if(!manualOrigin){
     const weight=clamp((t-origin.last)/(t-origin.t<2.4?Math.max(.05,t-origin.t):18),0,1)
     origin.x+=weight*(hip-origin.x)
     origin.scale+=weight*(scale-origin.scale)
     origin.last=t
   }
   const shift=mix(previous?.shift,clamp(side*(hip-origin.x)*W*46/origin.scale,-30,30))
   const lean=mix(previous?.lean,clamp(Math.atan2(side*dx,dy),-.4,1.45))
   const confidence=ids.reduce((sum,i)=>sum+p[i].visibility,0)/ids.length
   return previous={t,left,right,lean,shift,confidence,side,aspect:W/H,landmarks:p,world:w}
 }
 window.addEventListener('pagehide',()=>{if(video)stop()})
 return api
}
})();
