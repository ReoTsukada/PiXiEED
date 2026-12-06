const input=document.querySelector("[data-learning-search]");
const cards=[...document.querySelectorAll("[data-learning-card]")];
const count=document.querySelector("[data-learning-count]");
const empty=document.querySelector("[data-learning-empty]");
const summary=document.querySelector("#learning-result-summary");
const quickButtons=[...document.querySelectorAll("[data-learning-quick]")];
const reset=document.querySelector("[data-learning-reset]");
if(input&&cards.length){
  const normalize=value=>String(value||"").normalize("NFKC").toLocaleLowerCase("ja").replace(/[\\s　]+/g,"");
  let quick="";
  const update=()=>{
    const query=normalize(input.value);
    const fast=normalize(quick);
    let visible=0;
    for(const card of cards){
      const haystack=normalize(card.dataset.search+" "+card.textContent);
      const show=(!query||haystack.includes(query))&&(!fast||haystack.includes(fast));
      card.hidden=!show;
      if(show)visible++;
    }
    for(const section of document.querySelectorAll("[data-learning-section]")){
      const items=section.querySelectorAll("[data-learning-card]");
      section.hidden=items.length>0&&[...items].every(card=>card.hidden);
    }
    if(count)count.textContent=query||fast?visible+"件の記事":visible+"件の記事を掲載中";
    if(summary)summary.textContent=query||fast?visible+"件を表示中":"検索語を入れるか、目的から選んでください。";
    if(empty)empty.hidden=visible>0;
  };
  input.addEventListener("input",()=>{quick="";for(const button of quickButtons){const active=button.dataset.learningQuick==="";button.classList.toggle("is-active",active);button.setAttribute("aria-pressed",String(active));}update();});
  for(const button of quickButtons)button.addEventListener("click",()=>{
    quick=button.dataset.learningQuick||"";
    if(input.value)input.value="";
    for(const item of quickButtons){const active=item===button;item.classList.toggle("is-active",active);item.setAttribute("aria-pressed",String(active));}
    update();
    if(quick&&cards.filter(card=>!card.hidden).length===1)document.querySelector("[data-learning-card]:not([hidden])")?.focus({preventScroll:true});
  });
  reset?.addEventListener("click",()=>{input.value="";quick="";for(const button of quickButtons){const active=button.dataset.learningQuick==="";button.classList.toggle("is-active",active);button.setAttribute("aria-pressed",String(active));}update();input.focus();});
  update();
}