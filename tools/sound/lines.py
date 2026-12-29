import os,sys; sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','art')); import where
import json
P,A,N,R,T='am_fenrir','bm_george','am_onyx','bm_lewis','am_eric'; L=[]
def add(v,s,key,*t):
    for i,x in enumerate(t):
        sp=s
        if isinstance(x,tuple): x,sp=x
        L.append(dict(id=key+('' if len(t)==1 else f'.{i+1}'),v=v,t=x,s=sp))
# play-by-play and analyst
add(P,1.08,'c.intro','Good evening, and welcome to ringside.','A packed house here tonight, and what a match up we have for you.'); add(A,1.02,'a.intro','Two very good fighters. Styles make fights, and this should be a good one.')
add(P,1.08,'c.open','Here we go, then.','Both men out to the centre of the ring.','They are sizing each other up.'); add(A,1.04,'a.open','Look for the jab early. Whoever wins that battle wins this round.','Nobody is giving anything away in the first minute.')
add(P,1.12,'c.jab','Good jab.','Another jab gets home.','The jab lands clean.','Jab, right on the nose.'); add(A,1.05,'a.jab','That jab is setting everything up.')
add(P,1.14,'c.right','Right hand lands!','Good right hand!','Oh, that right hand got through!'); add(P,1.14,'c.left','Left hand lands!','Good left hand!','Oh, that left hand got through!')
add(P,1.14,'c.lhook','Left hook!','Left hook lands!','Big left hook!'); add(P,1.14,'c.rhook','Right hook!','Right hook lands!','Big right hook!')
add(P,1.12,'c.upper','Uppercut splits the guard!','Oh, the uppercut!','Lovely uppercut on the inside.'); add(P,1.12,'c.over','The overhand crashes in!','Swinging for the fences, and it lands!')
add(P,1.12,'c.body','Good work to the body.','Digs one in downstairs.','Thudding body shot!','Right under the elbow!'); add(A,1.05,'a.body','Those body shots will pay off in the later rounds.','You could hear that one from up in the seats.','Kill the body, and the head will follow.')
add(P,1.14,'c.combo','Puts them together nicely!','Three, four punches, all on target!','The combination lands!','Punches in bunches!'); add(A,1.05,'a.combo','That is lovely, fluid combination punching.')
add(P,1.14,'c.counter','Beautiful counter!','Countered him cleanly!','Caught him coming in!'); add(A,1.05,'a.counter','Made him miss, and made him pay.','That is all about timing.')
add(P,1.08,'c.block','Picked off on the gloves.','Blocked, and blocked again.'); add(A,1.04,'a.block','Good defence. High guard, nothing getting through.','He is reading those punches early.')
add(P,1.08,'c.slip','Slips it beautifully.','Nothing there to hit!'); add(A,1.04,'a.slip','Superb head movement.')
add(P,1.08,'c.miss','Swings, and misses.','Hits nothing but air.'); add(A,1.04,'a.miss','He is loading up too much. You can see it coming.')
add(P,1.18,'c.hurt','Oh! He is hurt! He is hurt!','That one shook him to his boots!','His legs have gone!','He is in all kinds of trouble!','This could be the beginning of the end!'); add(A,1.12,'a.hurt','He has to move, or cover up, right now!')
add(P,1.18,'c.kd','Down he goes!','He is down! He is down!','Oh, what a shot! And he hits the canvas!','Down! Down from a tremendous punch!'); add(A,1.05,'a.kd','He never saw that one coming.','That was a picture punch.')
add(P,1.10,'c.count','Can he beat the count?','He is trying to get up!'); add(A,1.02,'a.count','He needs to take every second of this.','He is looking for his legs.')
add(P,1.14,'c.up','He is up! He beats the count!','Back on his feet, and the referee lets it go on!'); add(A,1.04,'a.up','That is pure heart.')
add(P,1.16,'c.ko','It is over! It is all over!','That is it! What a finish!','He is out! A spectacular knockout!'); add(P,1.14,'c.tko','The referee has seen enough! It is all over!'); add(A,1.02,'a.ko','You will be seeing that one on the highlight reels for years.','A devastating finish. There was no coming back from that.')
add(A,1.0,'a.replay','Look at this again. Watch the shoulder turn over.','Here it is. Right on the button.','He walks straight onto it.')
add(A,1.03,'a.tired','He is blowing hard now.','The tank is emptying.'); add(P,1.06,'c.tired','The pace is starting to tell.')
add(P,1.14,'c.cut','He is cut! There is a cut over the eye!'); add(A,1.03,'a.cut','That cut could become a real problem.'); add(A,1.03,'a.swell','That eye is closing up.')
add(P,1.10,'c.ten','Ten seconds left in the round.','Ten seconds to go!'); add(P,1.06,'c.end','There is the bell.','And they head back to their corners.')
add(A,1.02,'a.close','Close round. You could make a case for either man.'); add(A,1.02,'a.big','That was a big round.','One way traffic, that round.'); add(P,1.06,'c.cards','We are going to the scorecards.'); add(A,1.02,'a.cards','I would not like to be a judge tonight.')
add(P,1.14,'c.new','We have a new lineal champion!'); add(P,1.12,'c.still','And still the champion!'); add(A,1.0,'a.new','He beat the man who beat the man.')
add(P,1.05,'c.lull','Hands up, looking for an opening.','Circling, waiting, picking the moment.'); add(A,1.03,'a.lull','Somebody needs to take the initiative here.','Feints and footwork. This is the chess match.')
W=dict(marsh=('Marsh','Ezra Marsh','From Baltimore. High Water!'),dolan=('Dolan','Cormac Dolan','From Galway, Ireland. The Anvil!'),senda=('Senda','Riku Senda','From Osaka, Japan. Quicksilver!'),adaru=('Adaru','Ikenna Adaru','From Enugu, Nigeria. Harmattan!'),arriaga=('Arriaga','Teo Arriaga','From Tijuana, Mexico. El Molino!'),horeniuk=('Horeniuk','Vadym Horeniuk','From Lviv, Ukraine. The Surveyor!'),quaye=('Quaye','Jonah Quaye','From London, England. Silk!'),vance=('Vance','Solomon Vance','From Detroit. The lineal champion of the world. The Standard!'))
for k,(s,f,h) in W.items():
    add(P,1.14,f'n.{k}.land',f'{s} lands!',f'Big shot from {s}!'); add(P,1.18,f'n.{k}.hurt',f'{s} is hurt!'); add(P,1.18,f'n.{k}.kd',f'Down goes {s}!'); add(P,1.08,f'n.{k}.att',f'{s} on the attack.'); add(P,1.08,f'n.{k}.jab',f'{s}, behind the jab.'); add(P,1.10,f'n.{k}.body',f'{s} goes to the body.'); add(P,1.14,f'n.{k}.win',f'{s} wins it!')
    add(N,.84,f'r.{k}',f'{h}'); add(N,.74,f'r.{k}.name',f'{f}!')
# ring announcer
add(N,.84,'r.vance2','From Detroit. The Standard!')
add(N,.86,'r.open','Ladies and gentlemen. Welcome, to the main event of the evening!'); add(N,.86,'r.title','For the lineal championship, of the world!'); add(N,.88,'r.red','Introducing first. In the red corner.'); add(N,.88,'r.blue','And his opponent. In the blue corner.'); add(N,.86,'r.new_man','The challenger!')
for i,w in enumerate('one two three four five six seven eight nine ten eleven twelve'.split()): add(N,.92,f'r.round{i+1}',f'Round {w}!')
add(N,.90,'r.final','The final round!'); add(N,.88,'r.cards','Ladies and gentlemen. We go, to the scorecards.'); add(N,.86,'r.winner','The winner.'); add(N,.88,'r.ud','By unanimous decision.'); add(N,.88,'r.sd','By split decision.'); add(N,.88,'r.md','By majority decision.'); add(N,.88,'r.ko','By knockout.'); add(N,.88,'r.tko','By technical knockout.'); add(N,.84,'r.new','And the new. Lineal champion of the world!'); add(N,.84,'r.still','And still. The lineal champion of the world!'); add(N,.88,'r.draw','This contest, is scored a draw!')
# referee
add(R,1.12,'f.box','Box!','Box on!'); 
for i,w in enumerate('One Two Three Four Five Six Seven Eight Nine Ten'.split()): add(R,1.05,f'f.{i+1}',f'{w}!')
add(R,1.12,'f.corner','Neutral corner! Go to the neutral corner!'); add(R,1.05,'f.hands','Look at me. Show me your hands. All right, box!'); add(R,1.12,'f.stop','That is it! It is over!'); add(R,1.05,'f.touch','Protect yourselves at all times. Touch gloves, and come out boxing.'); add(R,1.12,'f.out','You are out!')
# trainer, matching the advice shown between rounds
add(T,1.10,'t.cut','That eye is cut. Keep the glove high on that side, and box.'); add(T,1.10,'t.down','You went down. Clear your head, stay behind the jab, and move.'); add(T,1.10,'t.had','He was down! Do not chase it. The finish will come behind the jab.'); add(T,1.06,'t.blow','You are blowing hard. Pick your punches, and let your legs recover.'); add(T,1.10,'t.low','He is living at your body. Low guard, and make him pay for coming in.'); add(T,1.10,'t.easy','He is finding you too easily. Guard up, then slip and counter.'); add(T,1.10,'t.air','Too much air! Step in behind the jab before you let the right hand go.'); add(T,1.10,'t.dig','His body is gone. Keep digging downstairs, and his hands will drop.'); add(T,1.10,'t.jab','Where is the jab? It sets up everything else.'); add(T,1.10,'t.win','You are winning it. Same again, and keep your hands home after you punch.'); add(T,1.10,'t.close','Close round. Finish your combinations, and be last.')
add(T,1.12,'t.shout','Hands up! Hands up!','Behind the jab!','Move your head!','That is it! Again!','Body, body!','Let your hands go!','Get out of there!','Finish him!')
json.dump(L,open(where.WORK+'/snd/lines.json','w')); print(len(L),sum(len(l['t']) for l in L))
