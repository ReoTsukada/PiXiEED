// Original evaluation-only art direction. No runtime lookup. Coordinates on a 0..15 design grid.
const studies={
パンジー:'629550 leaf 77878f7f|38894e leaf 8e9bdacc|7851ab round 77453241618395|9257cc round 777291b1c2c4a6|bd87dd round 77533315173959|ca88e1 round 77b3d3e5e7c999|ae69ca round 7798ab9d6d4b58|53255a mark 765465759586b69787897a6746|ffce48 mark 66868767',
薔薇:'398357 flat 78888f7f|499358 leaf 7e4d3b6b7c|5a9d52 leaf 8d9bcabbab|b12649 round 244281b2d4c89a6a38|ed4258 round 354372a3b5a77855|a02247 mark 456484a585768766|ed324e round 24568799694836|cf2350 round 84b3d3d7b98a6987b6b4|ff7671 mark 44629273',
リンゴ:'995339 flat 7462617184|639b49 leaf 8391c1b394|db394e round 84533315193d5e8daecde9e5c3a3|ffaf86 mark 35545537',
宝石:'2378ce glass 1352b2e678|43c7ed flat 1362629678|1797d9 glass 1366e67e|72e9ec flat 5266a6b2|234dac flat a6e67e|a7fafa mark 34536646',
金属製の剣:'94614c wood 1d695a2e|b5d9ea metal 4984e1c679|6181af flat 59e179|edb250 metal 364586a99857|eeab46 metal 1c2d2f0e',
猫:'bc613b flat abccdbd9c8d7e8ebddbd|de8446 round 6898abbdbe4e4d5a|f4a85a round 326494c2c7a95937|ffdeac flat 6796a88958|372a42 mark 55566665|372a42 mark 9596a6a5|903744 mark 778778|ffe4b4 flat 6d7d7e6e|ffe4b4 flat 9dadae9e',
人物:'363654 flat 5999acce9e7b5e3e5b|cf8558 skin 649496b6c8d9ca99684a2a3856|388493 cloth 567696a6a9999a5a5747|e8a374 skin 527292a4956654|503044 flat 526191a283637455|35273b mark 83939484',
キャラクター:'443459 flat 59a9adbe8e7b6e3e4d|378377 cloth 5696b7caaa9b5b4a2a37|ffbf75 skin 34c4c8986838|40314e mark 56566666|40314e mark 9696a6a6|7555a3 cloth 24436191b3d424|ffbd4d metal 78897a69',
木:'8a4b38 wood 58989dbe4e6c|307555 round 1916354283b3c6e7e9ca997a593a|56a153 round 25436292b4c6a8876946|93bf4c round 336181a395665536',
住宅:'ffdea5 flat 2672d6de2e|b85041 flat 167292e6e78327|8a4d44 flat 69999e6e|4c7397 glass a8c8caaa|edc97c mark 38585a3a',
料理:'7393b8 round 19e9cbbc4c3b|fdf1d0 round 183554a4c5e8ca4a|ebae4d round 375484b5c89958|bf4834 round 466484b69777|77b354 leaf 67659486|fff2ad mark 95b69786',
水:'205aa0 flat 09f9ff0f|398bcc water 09477391c1d3a38587b8f7f99b6a3b09|98eeed mark 08467391c1d3a2846748|84dcf8 mark 2d6c9d6d',
風景:'efa173 flat 00f0ff0f|ffde89 flat 92b2c3c5b6968583|886795 flat 084489c5f8fa0a|415280 flat 0a5689b7fa|6199bd flat 0afaff0f|234855 flat 06194a6c2f0f|ffc389 mark 8bbbad9d'
};
export function study(name,size){
  return studies[name].split('|').map((s,i)=>{
    const [color,material,path]=s.split(' ');
    const n=c=>Math.round(parseInt(c,16)*(size-1)/15);
    if(path.length%2)throw Error(name);
    const points=path.match(/../g).map(([x,y])=>({x:n(x),y:n(y)}));
    return {name:'part'+i,color:'#'+color,material,points,role:material==='mark'?'accent':'mass'};
  });
}
export const subjects=Object.keys(studies);
export const sizes=[8,16,24,32,64,128,256];
