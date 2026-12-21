import {designScene} from './draw-native-design.mjs?rev=phase11-1';
self.onmessage=({data:{scene,w,h,settings}})=>{
  try{
    const {runs,colors,owner,summary}=designScene(scene,w,h,settings);
    self.postMessage({runs,colors,owner,summary},[owner.buffer]);
  }catch(error){self.postMessage({error:error.message});}
};
