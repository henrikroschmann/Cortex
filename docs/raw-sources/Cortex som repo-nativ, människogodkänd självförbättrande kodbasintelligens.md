# Cortex som repo-nativ, människogodkänd självförbättrande kodbasintelligens

## Sammanfattning för ledningen

Den här rapporten bygger främst på officiell dokumentation från entity["organization","Google DeepMind","AI lab"], entity["company","Ollama","local ai software"], entity["company","Framework","computer maker"], entity["company","AMD","chipmaker"], entity["company","NVIDIA","GPU vendor"], entity["company","Microsoft","software company"], entity["company","GitHub","developer platform"], entity["company","GitLab","devops platform"], entity["organization","NIST","US standards institute"], entity["organization","OWASP","appsec foundation"], entity["organization","Europeiska kommissionen","EU executive body"] och entity["organization","Integritetsskyddsmyndigheten","Swedish privacy authority"]. Slutsatsen är att idén är tekniskt och organisatoriskt genomförbar **om** den definieras som ett repo-nativt besluts- och förbättringssystem med människa i loopen, inte som en autonom “självkodande” agent. Gemma 4 har officiellt stöd för systemroll, tänkandeläge, funktionsanrop och långa kontextfönster, medan Ollama ger lokal API-surfacing, strukturerade svar, verktygsanrop och modellhållning i minne. Det räcker för en verklig MVP. citeturn29view0turn22view3turn22view4turn22view5turn35view0turn35view1turn22view7

Din befintliga 3090-server är det bästa startläget. RTX 3090 har 24 GB GDDR6X, och Gemma 4:s officiella ungefärliga inferensminne ligger kring 15,6 GB för 26B A4B i Q4_0 och 17,4 GB för 31B i Q4_0. Ollamas bibliotek listar också `gemma4:26b` som cirka 18 GB och `gemma4:31b` som cirka 20 GB. Det betyder att 26B och i många fall 31B är **möjliga** lokalt på 3090, men med begränsat utrymme för stor aktiv kontext, hög parallellism och aggressiv verktygsslinga. Den viktiga nyansen är att Ollama på 24–48 GiB VRAM som standard lägger sig på 32k kontext, så man ska inte designa MVP:n som om 128k eller 256k vore praktiskt gratis bara för att modellen stödjer det på pappret. citeturn13search0turn5view1turn28view0turn28view1turn22view6

Framework Desktop 128 GB är därför **inte nödvändig** för att bevisa idén, men den blir intressant när du vill köra större modeller mer bekvämt, få mer återstående minne för verktyg, eller experimentera med verkligt stora sammanhang och större lokala modeller. Framework anger 128 GB totalminne och upp till 96 GB dedikerat VRAM i Windows, med möjlighet att gå högre i Linux, och positionerar maskinen explicit för stora lokala modeller. Samtidigt är Linux den säkrare målplattformen för just Ollama på Ryzen AI Max: Ollamas officiella AMD-lista nämner Ryzen AI Max under **Linux**-stöd, men inte i Windows-listan, som fokuserar på diskreta Radeon-kort. För Cortex bör därför Framework ses som en **fas två-maskin**, helst Linux-baserad, inte som grundinvesteringen för MVP. citeturn5view2turn23view0turn24search7

Den största risken ligger inte i modellstorlek utan i fyra andra områden: kvaliteten på repo-ingestionen, styrningen av verktyg och data, beviskedjan från förslag till verifiering, och användarnas förtroende. NIST:s AI RMF och SSDF betonar livscykelstyrning, riskhantering och säker utveckling; OWASP lyfter prompt injection, informationsläckage, leverantörskedja och data-/modellförgiftning som centrala risker i generativa AI-system; IMY betonar dataminimering och konsekvensbedömning när personuppgifter behandlas. Ett Cortex utan stark policy-engine, verifieringspipeline och minnesdisciplin kommer därför sannolikt bli en dyr kodassistent med hög hallucinations- och förtroendeskuld. citeturn16view0turn16view1turn16view2turn16view3turn16view4turn16view5turn16view6

Min rekommendation är ett **Go för en begränsad MVP**, inte ett fullskaligt plattformsbygge. Starta med ett repo, två språk (C# och TypeScript), PR-baserat godkännande, lokal-only inference, verifiering via build/test/lint/bench, samt ett minne som endast får lära av **godkända** eller **avvisade** förslag med spårbar utfallsdata. Använd 3090 först. Lägg till Framework 128 GB först när du har verkliga mätdata som visar att sammanhangsstorlek, samtidighet eller modellklass är den faktiska flaskhalsen. Autotune bör dessutom behandlas som en optimeringsmodul, inte som ett arkitekturantagande: projektet rapporterar stora TTFT- och KV-cache-vinster i standardfall, men den egna agentbenchmarken visar blandade resultat i flerstegsscenarier. citeturn34view0turn34view1turn34view2turn2view0turn3view0turn4view0

## Idéns bärkraft och strategisk bedömning

Cortex bör definieras som ett system som läser **repo-struktur**, bygger stabila artefakter om symboler, beroenden, regler och beslut, paketerar uppgiftsrelevant kontext, låter en lokal modell föreslå patchar eller hjälpverktyg, och kräver mänskligt godkännande innan något får räknas som “lärdom”. Det är väsentligt starkare än en vanlig promptad kodassistent, eftersom det skapar ett beständigt lager av repo-kunskap och verifieringsresultat. Samtidigt måste det vara tydligt begränsat: modellen får föreslå, inte styra produktionsförändringar självständigt. Gemma 4:s inbyggda funktionsanrop och systemroll gör den lämplig för detta, men Google påpekar också uttryckligen att modellen **inte** kan exekvera kod själv och att all genererad kod måste valideras innan körning. citeturn29view0turn22view0

Det finns ett enkelt svar på frågan “kan jag göra mer med en större modell?”: **ja, men inte på det sätt som betyder mest först**. I Gemma 4:s officiella benchmarktabell slår 31B tydligt E4B och E2B på exempelvis LiveCodeBench v6, MMLU Pro och Codeforces ELO. Men i ett repo-nativt system är skillnaden mellan “stor modell utan repo-sanning” och “något mindre modell med korrekt symbolgraf, testbevis och policygates” ofta större än skillnaden mellan 26B och 31B. Den strategiska slutsatsen blir därför att modellstorlek ska optimeras **efter** repoingestion, verifiering och UX-trust, inte före. citeturn29view0

Följande sammanställning fokuserar på vad den officiella dokumentationen faktiskt säger om den hårdvara du redan har kontra den frivilliga uppgraderingsvägen. Källdata i tabellen nedan kommer från NVIDIA:s specifikationer, Google/Gemma-dokumentationen, Ollamas hårdvaru- och kontextdokumentation, samt Frameworks och AMD:s officiella produktsidor. citeturn13search0turn5view1turn22view6turn5view2turn23view0turn26search0

| Plattform | Officiella fakta | Praktisk betydelse för Cortex |
|---|---|---|
| 3090-server | 24 GB GDDR6X; Ollama defaultar till 32k kontext på 24–48 GiB VRAM; Gemma 4 26B/31B ligger ungefär i storleksordningen 18–20 GB i Ollamas library och 15,6–17,4 GB i Googles minnestabell | Mycket bra för MVP, särskilt med kontrollerad kontextbudget och sekventiell verktygskörning |
| Framework Desktop 128 GB | 128 GB totalminne, upp till 96 GB dedikerat VRAM i Windows, högre möjligt på Linux; marknadsförs för stora lokala LLM:er; Ryzen AI Max+ 395 har 16 kärnor/32 trådar och Radeon 8060S | Bra som fas två för större modeller, fler parallella jobb och större sammanhang |
| OS-stöd | Ollama körs nativt på Windows med NVIDIA-stöd; Ollamas AMD-lista för Linux inkluderar Ryzen AI Max+ 395, medan Windows-listan inte gör det | 3090 + Windows/Linux är direkt rimligt; Framework bör i praktiken behandlas som Linux-first om Ollama är kärnan |

Autotune är lovande men inte avgörande. Projektet beskriver sig som ett nollkonfigurerat lokalt inferenslager för Ollama och rapporterar i README i genomsnitt kortare TTFT och mindre KV-cacheanvändning, men deras egen agentbenchmark visar att förbättringarna inte är universella: “code_debugger” blev snabbare i väggtid efter fix, medan “research_synth” fortfarande presterade sämre än rå Ollama i den publicerade v2-serien. För Cortex betyder det att Autotune ska benchmarkas mot **dina** arbetslaster och aktiveras endast om det förbättrar den faktiska agentloopen, inte bara tokenpumpen. citeturn3view0turn4view0

```mermaid
flowchart LR
  Dev[Utvecklare] --> UI[Godkännande i PR eller IDE]
  Repo[Repo och Git-historik] --> Ingest[Ingestion\nRoslyn + TS Compiler API]
  Ingest --> Artifacts[.cortex-artefakter]
  Artifacts --> Context[Context engine]
  Memory[Minne\nbeslut, utfall, baslinjer] --> Context
  Policy[Policy engine\nsekretess, paths, verktyg] -. styr .-> Ingest
  Policy -. styr .-> Context
  Policy -. styr .-> Verify
  Context --> Proposal[Proposal engine\nLLM + verktyg]
  Proposal --> Verify[Verifiering\nbuild, test, lint, bench]
  Repo --> Verify
  Verify --> UI
  UI -->|godkänn eller avvisa| Memory
  UI -->|godkänn| CI[CI/CD och branch policy]
```

Arkitekturen ovan ligger nära vad de officiella plattformarna redan stödjer: lokal API-exponering i Ollama, tool calling och structured outputs för förslagsmotorn, AST-baserad repoingestion via Roslyn och TypeScript Compiler API, samt PR-baserade status checks och godkännanden i etablerade DevOps-plattformar. Den viktiga designavgränsningen är därför inte *om* detta kan byggas, utan *hur hårt* du håller isär repo-fakta, modelloutput, verifieringsbevis och lärande minne. citeturn35view1turn22view3turn22view4turn17view0turn18view0turn34view0turn34view1turn34view3turn34view4

## Personaperspektiv och verksamhetseffekt

Värdet av Cortex ser olika ut beroende på vem som bär risken. För ledning och styrning är det ett kvalitets- och hastighetssystem. För arkitektur är det en maskinläsbar karta över kodbasens avsikter. För utvecklarna är det bara värdefullt om det sparar tid utan att öka review-stress eller regressionsrisk. Tabellen sammanfattar de viktigaste skillnaderna. Stödet för PR-status, obligatoriska reviews och byggvalidering i GitHub, GitLab och Azure DevOps gör det realistiskt att lägga mänskligt godkännande i samma arbetsyta som teamen redan använder. citeturn34view0turn34view1turn34view2turn34view3turn34view4

| Persona | Primära mål | Framgångsmått | Största risker | Måste-funktioner | Operativ effekt | ROI-logik | Adoptionshinder |
|---|---|---|---|---|---|---|---|
| CTO | Kortare ledtid utan sämre kvalitet | lead time, change failure rate, rollback-rate, accepterade PR-förslag | hallucinerade patchar, svag verifiering, extra review-ljud | verifieringsgates, PR-integrering, revisionsspår | kräver tydligare branch policy och ägarskap | snabbare leverans på säkra diffar | brist på tillit och svaga testsviter |
| CIO | Data- och riskkontroll | 0 oavsiktliga dataegresser, DPIA-status, policy-efterlevnad | känslig kod i prompts, personuppgifter i minnet, oklar AI-styrning | lokal inference, dataklassning, retention, audit | mer governance-arbete tidigt | lägre moln-/dataexponeringsrisk | otydligt ansvarsägande |
| System-/lösningsarkitekt | Arkitekturspårning och enhetlighet | färre arkitekturavvikelser, bättre impact-analys | felaktig symbolgraf, stelnad eller felaktig “sanning” | AST+semantik, regler, ADR-minne, dependency-graph | kräver schema- och modellvård | mindre designglidning | initial modellering kostar |
| Senior utvecklare | Högkvalitativa förslag som går att lita på | compile-pass, test-pass, benchmark-pass, review-edits | för grunda eller för stora diffar, fel i edge cases | evidenspaket, små patchar, benchmarksmoke | mindre mekaniskt arbete, mer granskning | frigör tid från repetitivt jobb | skeptisk till “AI-noise” |
| Daglig utvecklare/användare | Snabb hjälp i vardagen | TTFT, uppgiftsledtid, nyttjandegrad, acceptansgrad | latency, kontextmissar, störd arbetsrytm | snabb lokal modell, IDE-stöd, enkel feedbackloop | lägre växlingstid | omedelbar produktivitetsvinst | friktion i setup och för mycket UI |

För CTO är den centrala frågan inte “hur smart modellen är” utan “kan vi göra förbättringar utan att försvaga releaseprocessen?”. Därför bör framgång definieras som högre andel små, säkra, verifierade förändringar som kan gå igenom samma PR- och branch-protection-regler som redan gäller. GitHubs required status checks och required reviews, liksom GitLabs merge request approvals och Azures build validation policies, passar mycket väl som godkännandeyta för ett människostyrt Cortex. En separat egen UI-plattform ger därför låg initial avkastning jämfört med att återanvända befintligt PR-flöde. citeturn34view0turn34view1turn34view2turn34view3turn34view4

För CIO är Cortex i första hand ett data- och styrningssystem. Lokalt körd inference via Ollama minskar risken för oavsiktlig dataexponering jämfört med att skicka känslig kod eller driftdata till externa tjänster, men det eliminerar inte skyldigheter kring personuppgifter, loggning, retention och intern åtkomstkontroll. IMY:s vägledning om AI och dataminimering är direkt relevant: samla bara in de personuppgifter som behövs, radera dem när ändamålet är uppfyllt, och genomför konsekvensbedömning när behandlingen sannolikt innebär hög risk. AI Act inför dessutom ett riskbaserat ramverk, men för de flesta interna kodassistansflöden är den största omedelbara juridiska frågan fortfarande dataskydd och intern kontroll, inte att systemet automatiskt blir “high risk”. Den senare bedömningen beror på användningsdomän. citeturn16view4turn16view5turn16view6turn30view1

För system- och lösningsarkitekten är Cortex bara så bra som sin representationsmodell. Roslyn ger syntaxträd, semantiska modeller och möjlighet att transformera syntaxnoder i C#, medan TypeScript Compiler API erbjuder Program, CompilerHost, SourceFile, traversering, type checker och watch-program. Det gör det möjligt att bygga en verklig repo-graf över symboler, beroenden och kontrakt i stället för att förlita sig på embedding-RAG över ren text. Utan detta kommer systemet att arbeta på ytnivå och ofta missa gränser mellan lager, offentliga API-kontrakt och transversala regler. citeturn17view0turn17view1turn18view0

För seniora utvecklare avgörs värdet av två saker: hur ofta förslagen faktiskt passerar verifiering, och hur mycket extra mental belastning review-steget får. Därför ska varje förslag innehålla tydlig avsikt, explicit filomfång, vilka tester som kördes, vilka regler som triggades och om någon benchmark påverkades. .NET ger ett standardiserat `dotnet test`-flöde, Microsoft beskriver även BenchmarkDotNet som ett repeterbart benchmarkverktyg för .NET, och ESLint är uttryckligen avsett att användas även i CI. Detta bör bli ryggraden i “bevispaketet” som utvecklaren granskar, inte fria modellresonemang eller långa tankespår. citeturn17view2turn17view3turn7search3turn15search1turn15search7

För den dagliga utvecklaren är latency och friktion viktigare än benchmarkpoäng. Ollama exponeras lokalt på `localhost:11434`, stödjer `keep_alive` för att hålla modeller i minnet, och har numera en dokumenterad VS Code-integration där lokala Ollama-modeller kan användas direkt i Copilot Chat-modellväljaren. Om du dessutom väljer att prova Autotune kan det, enligt projektets egen dokumentation, läggas som ett mellanlager med OpenAI-kompatibel endpoint. Det gör att Cortex kan användas både som intern tjänst och i utvecklarens vardagsverktyg utan att teamet först måste bygga en stor egen klient. citeturn35view1turn22view7turn25view0turn2view0

## Teknisk målarkitektur och krav

Det här avsnittet beskriver den tekniska kärnan som faktiskt behövs. Fokus ligger på krav som är stabila nog att bygga på: AST- och semantiknivå för C#/TypeScript, lokala modellanrop via Ollama, strukturerade svar och tool calling, verifieringsgates, PR-baserat godkännande och ett minne som lär av utfall snarare än av råa modellspår. Det är också här den nuvarande idén behöver skärpas mest. citeturn17view0turn18view0turn22view3turn22view4turn35view0turn34view2

### Ingestion för C# och TypeScript

C#-delen bör byggas ovanpå Roslyn, inte textskrapning. Microsofts Roslyn-dokumentation beskriver syntaxträdet som den primära strukturen för kodanalys och visar både syntaxanalys och syntaktisk transformation via `ReplaceNode` och `CSharpSyntaxRewriter`. För Cortex betyder det att du kan skapa stabila symbol-ID:n, klass-/metod-/namnrymdsgrafer, diagnostik och refaktoriseringsunderlag med kompilatorns egen modell som källa. citeturn17view0turn17view1

TypeScript-delen bör byggas på TypeScript Compiler API, med `Program`, `CompilerHost`, `SourceFile`, `TypeChecker`, AST-traversering och gärna watcher-baserad inkrementell uppdatering. Den officiella TypeScript-wikin visar både hur man kompilerar, traverserar AST och använder type checker för mer semantisk förståelse. Det här är avgörande om Cortex ska förstå exports, signatures, modulupplösning, typer och gränssnitt mellan paket i stället för att bara läsa filer som text. citeturn18view0

Den praktiska rekommendationen är därför två ingestion-lägen: ett snabbt **diff-läge** som indexerar enbart påverkade filer och närliggande symboler per commit/PR, och ett långsammare **fullindex-läge** som körs schemalagt eller vid större branchbyten. Diff-läget håller latency nere i vardagen; fullindex-läget återställer global konsistens när repo-strukturen förändras. Detta är en designslutsats i rapporten, men den följer direkt av hur Roslyn och TypeScript Compiler API är utformade för partiellt och programmatiskt arbete. citeturn17view0turn18view0

### Schema för .cortex-artefakter och minne

För en MVP bör `.cortex` vara **repo-nära, läsbart och versionsbart**, inte ett ogenomskinligt binärt lager. Min rekommendation är följande artefaktfamiljer.

| Artefakt | Form | Syfte |
|---|---|---|
| `.cortex/manifest.json` | JSON | repo-id, språk, indexversion, senaste fullindex |
| `.cortex/symbols/*.jsonl` | JSONL | symboler, filpositioner, signaturer, ägare |
| `.cortex/graph/dependencies.json` | JSON | projekt- och modulberoenden |
| `.cortex/rules/*.json` | JSON | arkitekturregler, paths, verktygspolicys |
| `.cortex/conventions.md` | Markdown | kodstil, naming, testmönster, review-praxis |
| `.cortex/decisions/*.md` | Markdown | kondenserade ADR:er och domänbeslut |
| `.cortex/tests/index.json` | JSON | testkartläggning per symbol, projekt eller feature |
| `.cortex/proposals/<id>/` | mapp | plan, diff-metadata, verifieringsresultat, beslut |
| `.cortex/memory/events.jsonl` | JSONL | accepterat/avvisat, orsak, utfall, reviewer |
| `.cortex/baselines/*.json` | JSON | benchmark- och kvalitetsbaslinjer |

Det kritiska är **vad som inte** ska lagras: rå chain-of-thought. Googles Gemma 4-best-practice säger uttryckligen att man i flerturnssamtal bara ska föra vidare det slutliga svaret, inte historiska tankespår. Det är en stark signal att Cortex-minnet ska spara *slutsatser, bevis, beslut och utfall* — inte modellen “inre prat”. För större Gemma-modeller måste du dessutom hantera att thought-taggar kan förekomma även när tänkande är avstängt, vilket gör parsing- och loggformat viktigt. citeturn29view0turn22view2

```mermaid
erDiagram
  REPO ||--o{ FILE : contains
  FILE ||--o{ SYMBOL : defines
  SYMBOL ||--o{ RELATION : links
  REPO ||--o{ ARTIFACT : emits
  PROPOSAL ||--o{ PATCH : contains
  PROPOSAL ||--o{ EVIDENCE : cites
  PROPOSAL ||--o{ VERIFICATION : triggers
  APPROVAL ||--|| PROPOSAL : decides
  MEMORY_EVENT }o--|| APPROVAL : derived_from
  POLICY ||--o{ TOOL_CAPABILITY : governs
  TOOL ||--o{ TOOL_RUN : executes
```

Det här entitieschemat bör läsas som en disciplinmekanism: varje förslag måste ha bevis, varje bevis måste kunna kopplas till verifiering, och varje minneshändelse ska härledas från ett explicit mänskligt beslut. Om den kedjan bryts kommer “självförbättringen” i praktiken bli självkonsoliderad bias. Det är den viktigaste arkitekturregeln i hela systemet. citeturn16view0turn16view2turn16view3

### Context engine och LLM-mönster

Context engine ska inte försöka hälla hela repot i modellen. På 3090 är det särskilt viktigt eftersom Ollama visserligen kan köra modeller med stora teoretiska kontextfönster, men dess VRAM-baserade default för 24–48 GiB ligger på 32k. Därför bör kontext byggas i lager: uppgiftsdiff, närliggande symboler, relevanta regler och ADR:er, relaterade tester, samt högst några få starkt relevanta minneshändelser. På så vis används modellens kontext för beslutsrelevant närhet snarare än som dålig ersättning för indexering. citeturn22view6turn29view0

Förslagsmotorn bör använda **olika inferensmönster för olika uppgifter**. Extraction, klassificering och policyläsning ska köra `think=false` och strukturerat JSON-svar via Ollamas `format`/schema-stöd. Planering, större refaktoreringsresonemang och patchstrategi kan köras med Gemma 4:s tänkandeläge aktiverat, men endast för den aktuella körningen och utan att tankespåren förs vidare till bestående minne. Verktygskrav ska skickas via tool calling eller funktionsanrop, inte via fri text. citeturn22view4turn22view5turn35view0turn22view3turn22view0turn29view0

Ett robust MVP-mönster är därför tredelat. **Först** en snabb extractorprofil för att generera ärende- eller repo-sammanfattning i JSON. **Sedan** en större plan-/patchprofil som arbetar på ett strikt kontextpaket och returnerar en explicit förslagsstruktur. **Till sist** en kritikerprofil som granskar diffen mot regler och verifieringsresultat innan något skickas till review. Om du standardiserar på Gemma 4 lokalt bör `gemma4:e4b` bära extractorrollen, `gemma4:26b` vara arbetsmodell för patchförslag, och `gemma4:31b` reserveras för djupare review eller svårare fall där latency får vara högre. Det är i linje med både Googles modellöversikt och Ollamas modellkatalog. citeturn29view0turn28view0turn28view2

### Verifieringspipeline, verktygsgenerering och godkännande

Verifieringspipelinen måste vara förstaklassig. För C# betyder det build och `dotnet test`; för TypeScript/JavaScript minst lint och en kompilationskontroll, där ESLint uttryckligen är byggd för att upptäcka problem även i CI. För prestandakänsliga delar i .NET bör du dessutom ha benchmark-smoke eller full BenchmarkDotNet-gates där det är relevant. GitHub kan ta emot SARIF från tredjepartsverktyg och visa kodskanningslarm i repot, vilket gör det möjligt att skicka både säkerhets- och kvalitetsresultat till samma gränssnitt som review sker i. citeturn17view2turn17view3turn15search1turn15search7turn7search3turn34view5turn34view6

Verktygsgenerering ska vara kraftigt begränsad. Google säger uttryckligen att Gemma inte exekverar kod själv och att genererad kod måste valideras innan körning. OWASP lyfter samtidigt prompt injection, känslig informationsläckage, supply-chain och data/model poisoning som kärnrisker. Därför bör varje genererat verktyg först produceras som **specifikation**, sedan som kod i isolerad arbetsyta, därefter passera egna tester, och till sist kräva mänskligt godkännande innan verktyget ens blir tillgängligt för framtida körningar. I Cortex är ett “verktyg” alltså närmare en PR-buren plugin än ett spontant shellkommando. citeturn22view0turn16view3turn16view2

Mänskligt godkännande bör i MVP:n bo där teamet redan arbetar: GitHub PR, GitLab MR eller Azure PR. GitHubs required status checks och required reviews, GitLabs approval-regler och Azures build validation policies ger allt du behöver för en första generations godkännandeflöde. Den separata UI/UX du faktiskt behöver i början är därför inte en ny plattform, utan ett standardiserat “förslagskort” med: sammanfattning, filomfång, riskklass, vilka regler som berörs, verifieringsresultat, benchmarkdelta, och föreslagen minnesuppdatering. Det är tillräckligt för att bygga förtroende. citeturn34view1turn34view2turn34view3turn34view4

### Infrastruktur, styrning och CI/CD-koppling

Ollama kör lokalt med API på `http://localhost:11434/api`, exponerar modeller via både CLI och officiella bibliotek, och kan hållas varm i minnet via `keep_alive`. På Windows körs det nativt med NVIDIA-stöd; på Linux kan det drivas som systemtjänst via systemd. För ett lokalt Cortex räcker det långt. Den infrastrukturella huvudfrågan är därför inte “hur distribuerar vi modeller?”, utan “hur isolerar vi arbetsytor, loggar säkert, och hur kopplar vi verifieringsresultat tillbaka till godkännandeflödet?”. citeturn35view1turn22view7turn23view1turn23view2

Datastyrningen bör utgå från tre principer. För det första: lokal inference som standard när repo eller testdata är känsliga. För det andra: dataminimering — samla inte mer i `.cortex` än som krävs. För det tredje: kör konsekvensbedömning när systemet behandlar personuppgifter på ett sätt som kan ge hög risk. IMY:s material gör det tydligt att en konsekvensbedömning är en dokumenterad, pågående process, inte en engångsövning. AI Act skapar ett bredare riskramverk, men den konkreta styrningen här börjar i dataskydd, åtkomstkontroll, retention och revisionsbarhet. citeturn16view4turn16view5turn16view6turn30view1

## Gap, risker och mitigeringar

Den nuvarande idén är stark i vision men har flera luckor som måste stängas innan den blir en pålitlig intern plattform. Den största systemrisken är att man hoppar direkt till “agentbeteende” utan att först ha en sanningsmodell för repot, ett tydligt policy-lager och en verifierad lärandeloop. Tabellen nedan prioriterar de viktigaste gapen efter risk och ansträngning. Bedömningen är rapportens egen syntes, men riskbilden stöds av NIST, OWASP, IMY och de officiella plattformsdokumenten. citeturn16view0turn16view2turn16view3turn16view5turn34view2

| Gap | Kategori | Risk | Insats | Varför det är farligt | Mitigering |
|---|---|---:|---:|---|---|
| Ingen eval-harness för verkliga repo-uppgifter | funktionell/teknisk | Hög | Medel | du vet inte om systemet förbättras eller bara låter bättre | bygg golden-task-suite med verifierbara repo-case |
| Svag eller obefintlig policy-engine | säkerhet/legal | Hög | Medel | prompt injection, filöverskridning, känslig kod i fel kontext | default-deny för paths, verktyg, nätverk och data-klasser |
| Inget skilje mellan fakta, modelloutput och minne | teknisk/organisatorisk | Hög | Medel | systemet lär sig av sina egna misstag | lagra endast godkända utfall och verifieringsbevis |
| Övertro på lång kontext på 3090 | teknisk | Medel | Låg | för hög latency, OOM, låg vardagsanvändbarhet | börja med små context packs och benchmarka uppåt |
| Tool-generation utan sandbox | säkerhet | Hög | Medel–hög | oavsiktlig exekvering av osäker kod | generera spec först, kör i isolerad workspace, kräv review |
| Svag repo-ingestion | teknisk | Hög | Medel | fel symbolgraf ger fel diffar och fel kontext | bygg på Roslyn + TS Compiler API från start |
| För tung egen UI från början | leverans | Medel | Låg | tid går till chrome i stället för kärnfunktion | återanvänd PR/MR/branch policies i MVP |
| Ingen benchmark-/perf-gate | teknisk/operativ | Medel | Medel | optimeringar skadar kritik kod utan att någon märker det | lägg in benchmark smoke, särskilt för hotspots |
| Oklar data- och personuppgiftshantering | legal/organisatorisk | Hög | Medel | intern regelefterlevnad brister även om modellen körs lokalt | dataklassning, retention, DPIA vid behov |
| Ansats att gå multi-repo för tidigt | skalbarhet | Medel | Hög | hög indexkostnad, låg precision, svår governance | börja med ett repo och en domän |
| Autotune antas vara generell vinst | teknisk | Medel | Låg | feloptimering ger sämre agentbeteende | benchmarka raw Ollama vs Autotune på egna arbetslaster |
| Brist på tydliga ägare | organisatorisk | Hög | Låg | ingen vet vem som godkänner minne, regler och rollout | definiera produktägare, policyägare och repoägare |

De två mest kritiska säkerhetshålen är verktygsgenerering utan sandbox och minnesuppdatering utan mänskligt filter. Det första öppnar för att modellen producerar exekverbar kod eller kommandon som senare återanvänds okritiskt. Det andra gör att systemet kan förstärka felaktiga lokala normer. OWASP:s riskkarta och Googles funktion-calling-varning talar tydligt emot båda dessa mönster. citeturn16view3turn22view0

Det mest underskattade organisationsgapet är användarförtroende. Ett Cortex som ofta producerar “nästan rätt” diffar eller kräver långa manuella korrigeringar kommer snabbt uppfattas som ytterligare en kanal för review-stress. Därför måste du mäta accepterade förslag, review-edits, regressionsgrad och hur ofta utvecklaren faktiskt väljer att använda systemet. Om inte det förbättras spelar modellkapacitet eller agentarkitektur mindre roll. Det är en slutsats i rapporten, men den ligger mycket nära hur GitHub, GitLab och Azure positionerar review-, approval- och status-checks som kvalitetsspärrar i själva arbetsflödet. citeturn34view0turn34view1turn34view3turn34view4

Det viktigaste juridiska gapet är oklar domänavgränsning. Ett internt kodintelligenssystem för vanlig applikationsutveckling är normalt inte samma sak som ett högrisk-AI-system, men om Cortex används i reglerade domäner eller blir en del av beslutsstöd i exempelvis rekrytering, vård eller säkerhetskritiska miljöer förändras bilden. Därför bör användningsområdet definieras explicit från början, och varje steg mot bredare användning kräva ny bedömning av dataskydd och AI-förordning. citeturn30view1turn16view5

## MVP, färdplan och beslutskriterier

MVP:n bör vara kompromisslöst liten men komplett i sin styrkedja. Det betyder inte “färre features” i största allmänhet, utan att du väljer de features som bevisar hela hypotesen: repoingestion, kontextpaketering, förslagsgenerering, verifiering, mänskligt godkännande och beslutsbaserat minne. Allt annat är antingen fas två eller ren distraktion. citeturn17view0turn18view0turn22view4turn34view2

### Rekommenderad MVP-omfattning

| Funktion | Prioritet | Ingår i MVP | Motivering |
|---|---|---|---|
| AST-ingestion för C# och TS | P0 | Ja | utan detta finns ingen repo-sanning |
| `.cortex`-artefakter | P0 | Ja | behövs för spårbarhet och minne |
| Context engine med diff + symbolnärhet | P0 | Ja | ger relevant lokal kontext |
| Proposal engine med JSON-svar | P0 | Ja | minskar flummiga svar och förenklar granskning |
| Verifiering: build/test/lint | P0 | Ja | nödvändig kvalitetsspärr |
| Enkel benchmark-smoke | P0 | Ja | skyddar mot tysta prestandaregressioner |
| PR-baserat godkännande | P0 | Ja | lägsta friktion och högst tillit |
| Policy-engine för paths/verktyg/data | P0 | Ja | centralt för säkerhet |
| Minne från godkända/avvisade utfall | P0 | Ja | kärnan i “självförbättring” |
| Verktygsgenerering | P1 | Delvis | börja med specifikationer, inte full fri exekvering |
| IDE-panel utöver PR | P1 | Nej initialt | trevligt, men inte nödvändigt för bevis |
| Multi-repo globalt minne | P2 | Nej | för tidigt och svårt att styra |
| Autonoma merges | P3 | Nej | direkt oförenligt med målbilden |

### Färdplan

```mermaid
gantt
  title Färdplan för Cortex
  dateFormat  YYYY-MM-DD
  axisFormat  %b
  section Bas
  Baslinjemätning och repoaudit        :a1, 2026-05-04, 14d
  Ingestion och .cortex-schema         :a2, after a1, 28d
  section Kärna
  Context engine och proposal engine   :b1, after a2, 21d
  Verifiering och policy-gates         :b2, after a2, 28d
  section Pilot
  PR-godkännande och beslutsminne      :c1, after b1, 21d
  Team-pilot på ett repo               :c2, after c1, 28d
  section Härdning
  SARIF/CI-CD-integration              :d1, after c2, 14d
  ROI-mätning och skala-eller-stopp    :d2, after d1, 21d
```

Tidslinjen ovan motsvarar ungefär 3–4 månader till en verklig MVP och 6–9 månader till en pilot som går att fatta investeringsbeslut på. Det är en arbetsuppskattning i denna rapport, inte ett offertunderlag. Den viktiga poängen är att “självförbättring” inte ska levereras i första sprinten; först måste du få en fungerande kedja från repoingestion till verifierat PR-förslag. citeturn34view5turn34view7

### Framgångsmått och bemanning

| Milstolpe | Nyckelmått | Målvärde |
|---|---|---|
| Efter baslinjemätning | andel golden tasks där verifiering kan köras ända till slut | >90% |
| Efter MVP | compile+test-pass på genererade små patchar | >60% |
| Efter pilot | accepterade förslag utan större omarbetning | >35% |
| Efter pilot | median TTFT i vardagsflöde | <2 s för extractor-spår, <6 s för plan-spår |
| Efter pilot | rollback-rate för accepterade patchar | <5% |
| Efter pilot | review-edits per accepterat förslag | tydligt lägre än baseline |
| Go till fas två | dokumenterad tidsvinst per utvecklare och vecka | tydligt positiv |

| Roll | Rekommenderad insats under MVP |
|---|---|
| Tech lead / arkitekt | 0,75–1,0 FTE |
| Verktygs-/backendutvecklare | 1,0 FTE |
| DevEx / integrationsutvecklare | 0,5–1,0 FTE |
| DevSecOps / CI-ägare | 0,25–0,5 FTE |
| Produktägare / pilotansvarig | 0,25 FTE |

En rimlig MVP ligger därmed kring **8–12 personmånader**. Med en illustrativ blandkostnad på 150 kSEK per FTE-månad motsvarar det ungefär **1,2–1,8 MSEK** i utvecklingskostnad. En pilot som går till 16–24 personmånader landar runt **2,4–3,6 MSEK**. Dessa siffror är rapportens egna kalkylantaganden och bör bytas mot er verkliga internkostnad eller konsultmix. De är dock tillräckligt offensiva för ett buy/go/no-go-beslut. 

### Infrastrukturella kostnader och ROI

Infrastrukturkostnaden för MVP kan hållas låg eftersom du redan har 3090-servern. Praktiskt innebär det att den initiala hårdvarukostnaden främst är lagring, backup och eventuella stabilitetskomponenter, vilket i många miljöer betyder låg tvåsiffrig tusentalnivå i SEK snarare än en ny AI-investering. Vill du addera en Framework 128 GB som fas två-maskin hittade jag aktuella regionala officiella priser på **CHF 2 489** respektive **PLN 12 789** inklusive moms för 128 GB-mainboardkonfigurationen, och Frameworks egen blogg säger att 128 GB-priset har justerats upp på grund av LPDDR5x-kostnader. Det pekar mot att en komplett svensk workstation sannolikt hamnar i storleksordningen **30–40 kSEK**, men just den SEK-siffran är en uppskattning eftersom jag inte fick fram en ren svensk produktnotering för komplett 128 GB-konfiguration. citeturn27view0turn27view1turn27view2

ROI ska därför inte primärt motiveras med “billig modellkörning”, utan med **färre manuella analysloopar**, **snabbare säkra patchar**, **mindre review-friktion**, och **minskad beroende av extern dataegress för känslig kod**. Om pilotmätningen inte visar tydlig tidsvinst i verkliga uppgifter eller förbättrad kvalitet i PR-flödet ska satsningen stoppas eller kraftigt omformas, oavsett hur bra demon ser ut. citeturn16view4turn16view5turn34view2

### Beslutschecklista för buy, go eller no-go

| Fråga | Go | Villkorat go | No-go |
|---|---|---|---|
| Har ni pålitlig build/test/lint i minst ett pilotrepo? | Ja | Delvis | Nej |
| Kan ni köra lokal inference utan policyproblem? | Ja | Ja, efter policydesign | Nej |
| Finns tydliga repoägare och reviewers? | Ja | Delvis | Nej |
| Accepterar ni PR-baserat human approval som grundmodell? | Ja | Ja, men vill ha IDE-view senare | Nej |
| Är målet assistans och förbättring, inte autonom merge? | Ja | Ja, med framtidsvision | Nej |
| Har ni möjlighet att mäta golden tasks och ROI? | Ja | Delvis | Nej |
| Är användningsdomänen oreglerad eller hanterbar juridiskt? | Ja | Kräver DPIA/bedömning | Oklart och högrisk |

Den rätta slutsatsen för din idé är **buy/go för MVP**, **inte** buy/go för full intern plattform från dag ett. Köp bara mer hårdvara nu om du har ett sekundärt användningsfall för den direkt. Annars är det starkare att först bevisa arbetsflödet på 3090 och låta benchmarkdata avgöra om Framework 128 GB verkligen behövs. citeturn13search0turn5view2turn23view0

## Lokal setup, prompts och simuleringsplan

För den lokala miljön rekommenderar jag en enkel men disciplinerat uppdelad setup. Kör Ollama på den maskin där GPU:n sitter, exponera endast det lokala API:t eller ett strikt internt nätsegment, använd `keep_alive` för att slippa onödiga modellreloads, och separera modellrollerna så att snabb extraction inte konkurrerar med djup patchgenerering. Om du vill använda IDE som klient kan VS Code ta in lokala Ollama-modeller direkt via sin konfigurerade modellväljare. citeturn35view1turn22view7turn25view0

### Rekommenderad lokal modellprofil för 3090 + Ollama + Gemma 4

| Syfte | Modellprofil | Rekommendation |
|---|---|---|
| Snabb extraction, ärendeanalys, regelklassning | `gemma4:e4b` | snål, snabb, bra för JSON/struktur |
| Huvudmodell för plan och patchförslag | `gemma4:26b` | bästa balans för 24 GB-klassen |
| Djupare granskning eller svårare fall | `gemma4:31b` | starkare benchmark, men mindre headroom |
| Alternativ baseline för ren kodning | kodspecialiserad 14B-klass | benchmarka mot Gemma 4 innan standardisering |

Det finns två viktiga nyanser här. För det första: Google visar att 31B är starkare än 26B på flera text- och kodrelaterade benchmark, men 26B A4B MoE är mer effektiv i inferens eftersom bara en del av parametrarna är aktiva. För det andra: Autotunes egen rekommendationsmatris pekar 24 GB-användare som prioriterar kodning mot en kodspecialiserad 14B-profil snarare än Gemma 4. Min praktiska slutsats är därför att du **kan** standardisera på Gemma 4 för ett enhetligt Cortex, men du bör ändå benchmarka en kodspecialiserad baseline innan du låser modelldesignen för daglig coding-assistans. citeturn29view0turn28view1turn2view0

### Föreslagna arbetsflöden

För extraction och rule-packing ska du använda strukturerade svar med tänkande avstängt. För planering ska du använda Gemma 4:s systemroll och valfritt tänkandeläge. För patchgenerering ska du förbjuda fria opaka svar och i stället tvinga fram en struktur som innehåller ändamål, fileset, riskklass, verifieringsplan och förväntade sidoeffekter. Ollamas API stödjer både `system`, `format` och `think`, vilket gör detta direkt implementerbart lokalt. citeturn35view0turn22view4turn22view5

```text
SYSTEM
Du är Cortex Extractor. Läs endast det bifogade context-paketet.
Returnera ENDAST JSON enligt schema:
{
  "task_type": "...",
  "affected_symbols": [],
  "candidate_tests": [],
  "policy_flags": [],
  "missing_context": [],
  "confidence": 0.0
}
Regler:
- inga diffar
- inga fria råd
- inga antaganden som inte kan härledas ur context-paketet
```

```text
SYSTEM
Du är Cortex Planner. Målet är att föreslå en liten, verifierbar förändring.
Arbeta i följande ordning:
1. Sammanfatta problemet i högst 5 meningar.
2. Identifiera minsta möjliga patchyta.
3. Lista risker och vilka tester som måste köras.
4. Returnera ENDAST struktur:
{
  "summary": "...",
  "files": [],
  "symbols": [],
  "plan_steps": [],
  "risks": [],
  "verification": [],
  "needs_human_input": []
}
```

```text
SYSTEM
Du är Cortex Toolsmith. Du får INTE anta att genererad kod kommer köras direkt.
Generera endast ett verktygsförslag i två delar:
1. manifest med namn, paths, tillåtna kommandon och resursgränser
2. testplan
Inga shellkommandon får exekveras. Ingen nätverksåtkomst får krävas utan explicit flagga.
```

### Praktisk lokal körning

```bash
# Håll Ollama varm lokalt
curl http://localhost:11434/api/generate -d '{"model":"gemma4:e4b","keep_alive":-1}'

# Snabb extractor
curl http://localhost:11434/api/generate -d '{
  "model":"gemma4:e4b",
  "system":"Du är Cortex Extractor...",
  "prompt":"<context-pack>",
  "format":"json",
  "think":false
}'

# Djupare planering
curl http://localhost:11434/api/generate -d '{
  "model":"gemma4:26b",
  "system":"<|think|> Du är Cortex Planner...",
  "prompt":"<context-pack>",
  "think":true
}'
```

Om du provar Autotune kan du använda det som benchmarkat mellanlager snarare än som kärnberoende. Projektet beskriver både ett snabbt “proof”-kommando och ett OpenAI-kompatibelt serverläge, vilket passar bra för en A/B-jämförelse mellan rå Ollama och optimerat inferenslager. Eftersom deras publicerade agentbenchmark är blandad bör du mäta ditt eget Cortex-flöde med och utan Autotune innan du gör det till standard. citeturn3view0turn4view0

### Simuleringsplan för validering

Det mest övertygande testet är inte en demo utan en **kontrollerad simuleringssvit** med golden tasks från ditt riktiga repo. Bygg 20–40 uppgifter i fyra klasser: liten bugfix, tvärgående refaktorering, regel-/policy-brott, och verktygsgenerering. Kör varje uppgift i tre varianter: baseline människa utan Cortex, människa med statisk repo-dokumentation, och människa med Cortex. Om du vill isolera modelleffekten lägger du dessutom till Gemma 4 26B kontra 31B, och rå Ollama kontra Autotune. Ollamas API returnerar `total_duration`, `load_duration`, `prompt_eval_count`, `prompt_eval_duration`, `eval_count` och `eval_duration`, vilket gör mätningen konkret och jämförbar. citeturn35view0turn3view0

| Scenario | Vad som mäts | Pass-kriterier |
|---|---|---|
| Liten bugfix | compile-pass, test-pass, ledtid, review-edits | minst 60% verifierade patchar i MVP |
| Tvärgående refaktor | symbolprecision, filomfång, regressionsgrad | inga oavsiktliga områdesläckor |
| Policy-/regelbrott | blockeringsprecision, falska positiva | hög precision viktigare än recall i början |
| Verktygsgenerering | manifestkvalitet, sandbox-efterlevnad, testbarhet | inga verktyg utan godkänd spec+testplan |
| Lång kontext | TTFT, prompt_eval_duration, OOM/latency | ingen systemisk degradering i vardagsflödet |
| Lärandeloop | förbättras acceptansgraden över tid? | ja, utan högre rollback-rate |

För varje körning bör du samla minst följande metrics: TTFT, total wall time, prompt-eval-tid, genereringshastighet, VRAM/RAM-topp, antal körda verifieringssteg, compile/test/lint/bench-utfall, reviewer-beslut, antal manuella ändringar efter förslag, samt om förslaget senare rullades tillbaka. Lägg dessutom till en enkel kvalitativ etikett från review: “nyttig”, “nästan rätt”, “missvisande”, “farlig”. Det senare måttet är ofta mer informativt för adoption än rå benchmarkpoäng. citeturn35view0turn32search9

### Öppna frågor och begränsningar

Det finns tre osäkerheter som återstår. För det första har jag inte sett oberoende, bred, tredjepartsvalidering av Autotunes agentnytta; de data jag hittat är huvudsakligen projektets egna, och de visar både styrkor och svagheter. För det andra kunde jag hitta tydliga officiella Framework-specar och regionala nuvarande 128 GB-priser för mainboard-varianten, men inte en ren svensk, komplett checkout för en full 128 GB Desktop-konfiguration; SEK-siffrorna i rapporten är därför medvetna uppskattningar. För det tredje beror AI Act-bedömningen i praktiken på domän och användning; rapporten är analytisk och operationell, inte juridisk rådgivning. citeturn4view0turn27view0turn27view1turn27view2turn30view1turn16view5

Den starkaste sammanfattningen är därför denna: **Cortex är en bra idé om du bygger det som ett verifierat, repo-nativt beslutsstöd som lär av godkända utfall — inte som en autonom agent som försöker ersätta repoägande, review och teknikledning.** Den bästa nästa investeringen är sannolikt inte mer modellstorlek, utan en skarp MVP på 3090 som bevisar ingestion, verifiering, minne och mänskligt godkännande under verkliga arbetsuppgifter. citeturn29view0turn22view3turn22view4turn34view2turn16view2