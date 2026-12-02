// Emergency triage is deterministic and runs before ordinary coaching or any network request.
const chest=String.raw`(?:груд[іиюь]|грудях|грудин[аеиу]|грудиною|грудиной|грудн(?:ая|ой|ій|ую|ої|а) (?:клетк[аеуи]|клітц[іи]|клітк[аиу]))`;
const pain=String.raw`(?:бол[ьию]|болит|болить|боли[тл][аи]?|біл[ьію]|забол[еі]л[аои]?|тисне|стиск[а-яіїє]*|сдав[а-я]*|давит|давлени[ея]|тиск|тяжесть|важкість|дискомфорт|жжен[иея]+|печ[еі]|печіння|колет|закололо|пече|жжет|жгло|жгет|сжимает|ломит|сдавливает|тиснул[оаи]|припекло|сжал[оаи]|сжима[а-я]*|сдавил[оаи]|здавил[оаи]|здавлю[а-яіїє]*|стиснул[оаи]|стис[нт][а-яіїє]*|придавило|давило|зажало|давить|тяжело|важко)`;
// Phrases can include modifiers, but must not join words across negation or clauses.
const symptomGap=String.raw`(?:(?!(?:нет|немає|нема|без|не|no|not|without|и|і|а|или|або|and|or)(?!\p{L}))[\p{L}]+ )`;
const symptoms=[
 String.raw`${pain} ${symptomGap}{0,3}${chest}`,
 String.raw`${chest} ${symptomGap}{0,3}${pain}`,
 String.raw`(?:(?:can t explain|not sure why) my chest (?:hurts|burns)|chest (?:pain|pressure|tightness|discomfort|heaviness|burning|ache|hurts|burns|feels (?:tight|heavy|crushed|squeezed))|(?:pain|pressure|tightness|discomfort|heaviness|burning|ache) (?:in|across|behind) (?:my |the |his |her )?chest|tight chest|(?:tight|heavy|squeezing|burning) (?:feeling |sensation )?in (?:my |the )?chest)`,
 String.raw`(?:потерял[аи]? сознание|теряю сознание|потер[яе] сознания|обморок[ае]?|предобморочн[а-я]* состояни[ея]|(?:втратив|втратила|втрачаю|втрата|втрату) свідом[іо]ст[ьі]|знепритомн[а-яіїє]*|непритомн[а-яіїє]*|pass(?:ed|ing)? out|faint(?:ed|ing)|(?:lost|losing) consciousness|about to faint|(?:чуть не|вот вот) (?:упал[ау]? в обморок|отключил(?:ся|ась)|отключусь)|(?:мало не|ледь не) (?:знепритомнів|знепритомніла|знепритомнію)|nearly (?:passed out|fainted))`,
 String.raw`(?:не могу (?:нормально |свободно |полноценно |глубоко )?(?:дышать|вдохнуть|вздохнуть)|не можу (?:нормально |вільно |повноцінно |глибоко )?(?:дихати|вдихнути)|(?:трудно|тяжело) (?:дышать|вдохнуть)|важко (?:дихати|вдихнути)|(?:затруднен[а-я]*|затруднилось) дыхани[ея]|утруднен[а-яіїє]* дихання|не хватает воздуха|бракує повітря|задыхаюсь|задихаюсь|(?:внезапн[а-я]*|сильн[а-я]*|раптов[а-яіїє]*|виражен[а-яіїє]*) (?:одышк[а-я]*|задишк[а-яіїє]*)|(?:одышк[а-я]*|задишк[а-яіїє]*) (?:в покое|у спокої)|(?:can t|cannot) (?:breathe(?: properly| normally)?|catch (?:my|a) breath|take a (?:full|deep) breath)|(?:severe|sudden) (?:shortness of breath|breathlessness)|struggling to breathe|нечем дышать|нема чим дихати|немає чим дихати|воздуха не хватает|повітря бракує|перехватило дыхание и не отпускает|дихання перехопило і не відпускає|can t get enough air|gasping for air)`
].map(p=>new RegExp(`(?<![\\p{L}\\p{N}])${p}(?![\\p{L}\\p{N}])`,"giu"));
const negBefore=/(?:^| )(?:(?:нет|нема|немає|никакой|no|denies|deny)(?: (?:резко[йї]|остро[йї]|сильно[йї]|гостро[йї]|сильної|sharp|severe|sudden|current)){0,2}|(?:без|without)(?: (?:резкой|острой|сильной|sharp|severe|sudden))?|(?:not having|not experiencing|don t have|do not have|не было|не було|не испытываю|не ощущаю|не болела|не болели|не болел|не відчуваю|не маю)) $/iu;
const negAfter=/^ (?:(?:нет|нема|немає|отсутствует|відсутній|absent)(?!\p{L})|не (?:было|було|испытываю|відчуваю|болит|болить)(?!\p{L}))/iu;
const conditionalPattern=/(?:^| )(?:если (?:вдруг )?(?:появится|возникнет|будет|почувствую)|якщо (?:раптом )?(?:з явиться|виникне|буде|відчую)|what if|if i (?:ever )?(?:get|develop|have)|translate (?:the |this )?phrase|переведи фразу)(?!\p{L})/iu;
const urgentNow=/(?:^| )(?:прямо сейчас|у меня сейчас|это случилось|почувствовал[аи]?|появилась|возникла|сжало|сдавило|здавило|стиснуло|сейчас (?:болит|давит|у меня)|зараз (?:болить|тисне|в мене)|з явився|з явилася|right now|just (?:started|felt|got)|i m having)(?!\p{L})/iu;
const wordsOf = text => text
 // Keep explicit muscle soreness separate from central chest symptoms.
 .replace(/(?<!\p{L})(?:в (?:моих )?)?груд[а-яіїє]* м[ы’']?яз[а-яіїє]*|(?<!\p{L})(?:в )?груд[а-я]* мышц[а-я]*|(?<!\p{L})chest muscles?(?!\p{L})/giu," | ")
 .replace(/[^\p{L}\p{N}]+/gu," ").trim();
const copy={
 ru:["Немедленно прекратите тренировку.","Если эти симптомы возникнут, немедленно прекратите тренировку.","Сразу вызовите экстренную помощь: в Украине 103 или 112, в другой стране звоните по местному экстренному номеру. Не садитесь за руль и не добирайтесь за помощью самостоятельно. Следуйте указаниям диспетчера."],
 uk:["Негайно припиніть тренування.","Якщо ці симптоми виникнуть, негайно припиніть тренування.","Одразу викличте екстрену допомогу: в Україні 103 або 112, в іншій країні телефонуйте за місцевим екстреним номером. Не сідайте за кермо і не добирайтеся по допомогу самостійно. Дотримуйтеся вказівок диспетчера."],
 en:["Stop exercising immediately.","If these symptoms occur, stop exercising immediately.","Call emergency services immediately. In Ukraine, dial 103 or 112; elsewhere, use the local emergency number. Do not drive yourself or try to get to care on your own. Follow the dispatcher's instructions."]
};
export function emergencyCoachReply(message) {
 const text=String(message??"").normalize("NFKC").toLowerCase().replace(/[\p{Cf}\u0300-\u036f]/gu,"").replace(/ё/g,"е").replace(/([а-яіїєa-z])([.!?;,])(?=[а-яіїєa-z])/giu,"$1$2 ");
 const hit=text.split(/[.!?;,:\n]+|\s+(?:но|однако|але|проте|but|however)\s+/iu).some(clause=>{
  const words=wordsOf(clause);
  return symptoms.some(rule=>[...words.matchAll(rule)].some(m=>!negBefore.test(words.slice(0,m.index))&&!negAfter.test(words.slice(m.index+m[0].length))));
 });
 if(!hit)return null;
 const words=wordsOf(text);
 const lang=/[а-яіїєґ]/iu.test(text)?(/[іїєґ]/iu.test(text)||/(?:^| )(?:що|зараз|під час|після|пече|тисне|мене)(?: |$)/iu.test(words)?"uk":"ru"):"en";
 const conditional=!urgentNow.test(words)&&conditionalPattern.test(words);
 return {provider:"local",emergency:true,text:copy[lang][conditional?1:0]+" "+copy[lang][2]};
}
