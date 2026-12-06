const input=document.querySelector("[data-learning-search]");
const cards=[...document.querySelectorAll("[data-learning-card]")];
const count=document.querySelector("[data-learning-count]");
const empty=document.querySelector("[data-learning-empty]");
if(input&&cards.length){
  const normalize=value=>String(value||"").normalize("NFKC").toLocaleLowerCase("ja").replace(/[\\s　]+/g,"");
  const update=()=>{
    const query=normalize(input.value);
    let visible=0;
    for(const card of cards){const show=!query||normalize(card.dataset.search+" "+card.textContent).includes(query);card.hidden=!show;if(show)visible++;}
    for(const section of document.querySelectorAll("main>section[id]")){const items=section.querySelectorAll("[data-learning-card]");if(items.length)section.hidden=[...items].every(card=>card.hidden);}
    if(count)count.textContent=query?visible+"件の記事":visible+"件の記事を掲載中";
    if(empty)empty.hidden=visible>0;
  };
  input.addEventListener("input",update);update();
}