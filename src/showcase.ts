import { Ban, BoomBox, ChevronRight, Coins, ListFilter, LockKeyhole, RadioTower, RefreshCw, SkipForward } from "lucide-static";
import { portraitFile } from "./assets";
import { CHAR_BY_ID } from "./data/characters";
import { HATS, SKINS } from "./data/cosmetics";
import { WEAPON_BY_ID } from "./data/weapons";
import { QUESTS } from "./data/quests";
import { illustration } from "./kit";
import { hasUnlock, rankOf, type SaveData } from "./save";
import { unlockName } from "./names";

export const upgrades:Record<string,[string,string]>={
  refresh:[RefreshCw,"+1 reroll per run"],
  banish:[Ban,"+1 banish per run"],
  skip:[SkipForward,"+1 skip per run"],
  silver:[Coins,"+2.5% silver per run"],
  toggler:[ListFilter,"Choose which items can drop"],
  boombox:[BoomBox,"Choose your soundtrack"],
};

export function portrait(id:string,skin?:string,bare=false) {
  const uniform=SKINS.find(s=>s.charId===id && s.id===skin) ?? SKINS.find(s=>s.charId===id && s.unlock==="default")!;
  return `<img class="portrait" src="${portraitFile((bare?"bare-":"")+uniform.id)}" alt="${CHAR_BY_ID[id].name} · ${uniform.name}" loading="lazy">`;
}

export function rewardArt(unlock:string) {
  const [kind,id]=unlock.split(":");
  if(kind==="char" && CHAR_BY_ID[id]) return portrait(id);
  if(kind==="map") return RadioTower;
  if(kind==="shop") return upgrades[id]?.[0] ?? Coins;
  if(kind==="item" || kind==="wep" || kind==="tome") return illustration(id,kind==="wep");
  return Coins;
}

export function featuredQuest(save:SaveData) {
  const available=QUESTS.filter(q=>q.unlock && !save.quests.includes(q.id) && !hasUnlock(save,q.unlock) && unlockName(q.unlock));
  return available.find(q=>q.id===save.trackedQuest) ?? available.find(q=>q.id==="q-revolver")
    ?? available.find(q=>q.unlock.startsWith("wep:")) ?? available[0];
}

export function hatArt(id:string) {
  return `<img class="headgear" loading="lazy" src="${portraitFile("hat-"+id)}" alt="">`;
}

export function showcase(save:SaveData,id:string) {
  const c=CHAR_BY_ID[id], uniform=SKINS.find(s=>s.id===save.skins[id]), hat=HATS.find(h=>h.id===save.hat);
  const reward=featuredQuest(save);
  const goal=reward?.id==="q-revolver" ? `${save.kills.toLocaleString()} / 7,500 kills` : reward?.name;
  return `<section class="showcase" aria-label="Current operator">
    <button id="inspect" aria-label="View operators">${portrait(id,uniform?.id,!!hat)}${hat?`<img class="worn" src="${portraitFile("worn-"+hat.id)}" alt="${hat.name}">`:""}</button>
    <div class="ident">
      <small>Rank ${rankOf(save,id)}</small>
      <button class="callsign" id="operators"><b>${c.name}</b><span>Operators ${ChevronRight}</span></button>
      <button id="uniform">${uniform?.name ?? "Default"} uniform${hat?" · "+hat.name:""} ${ChevronRight}</button>
      <div class="starting">${illustration(c.startWeapon,true)}${WEAPON_BY_ID[c.startWeapon].name}</div>
    </div>
    ${reward?`<button id="target" data-quest="${reward.id}"><i>${rewardArt(reward.unlock)}</i><span><small>${LockKeyhole} Unlock · ${unlockName(reward.unlock)}</small>${goal}</span>${ChevronRight}</button>`:""}
  </section>`;
}
