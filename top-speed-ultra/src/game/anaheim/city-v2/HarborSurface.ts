// The street switch is fixed when the game loads. Omit all four long
// fragments when the player cannot enter Harbor. With the streets open,
// compile once and use the existing uniform as the lazy modules arrive.
import { STREETS_CLOSED } from '../../streets-open';

export const HARBOR_BAYS = STREETS_CLOSED ? '' : /* glsl */ `
      // Both the noon glass and evening spill see the same furniture.
      // Bounds cover just the three ground-floor glazed storefronts.
      bool hbMarket = cityPos.x < -7858. && cityPos.x > -7861. && cityPos.z < -8369. && cityPos.z > -8380.;
      // Only the public ground-floor glass of the inn. The south lobby
      // faces Orangewood and the corner lounge wraps both short returns.
      bool hbLounge = cityPos.x < -7909. && cityPos.x > -7924.5 && cityPos.z < -8436. && cityPos.z > -8450.;
      bool hbHall = hbLounge || (cityPos.x < -7924.3 && cityPos.x > -7989.4 && cityPos.z < -8437. && cityPos.z > -8438.);
      // The diner has taller transoms than the other ground floors.
      bool hbCafe = cityPos.x < -7822. && cityPos.x > -7852. && cityPos.z < -8427. && cityPos.z > -8453.;
      bool hbRoom = urbanHarbor && citySkin > 135.5 && ((hbCafe && cityPos.y < 3.65) ||
        (cityPos.y < 3.15 && (hbMarket || hbHall ||
        (cityPos.x < -7822. && cityPos.x > -7852. && cityPos.z <= -8453. && cityPos.z > -8474.))));`;

export const HARBOR_ROOMS = STREETS_CLOSED ? '' : /* glsl */ `
        // The diner and reception desk share the shop ray. Rear teak
        // boards, a lit service pass and a lower foreground booth slide
        // at independent depths. No extra pass, atlas or program.
        // East return of lot 3869. Stop before the next full-height
        // pane. Both the pickup window and the little door light use
        // their physical frames instead of the generic 35 cm kick plate.
        bool serviceH=hbCafe && cityPos.x > -7823.2 && cityPos.z > -8433. && abs(wn.x) > .98;
        if (hbRoom && hbHall) {
          // Use metre coordinates spanning the entire glazing run. A timber
          // wall, abstract seascapes, pendant globes and a stone desk sit
          // at four different depths. The lounge faces onto both streets.
          vec2 anchor=hbLounge ? vec2(7910.,8436.5) : vec2(7956.8,8437.6);
          vec2 org=vec2(dot(cityPos.xz+anchor,tg),cityPos.y);
          vec2 offset=rt.xy/max(rt.z,.23);
          vec2 back=org+offset*5.1, mid=org+offset*3.17, fore=org+offset*1.32;
          float aa=clamp(fw,.009,.24);
          float slat=(.5+.5*cos(back.x*32.))*(1.-smoothstep(.025,.126,aa));
          vec3 wall=vec3(.153,.063,.032)+vec3(.097,.042,.012)*slat;
          // A single framed horizon behind reception. At the outer
          // wall use a rippled curtain, a reading alcove and distant
          // vertical screens. Keep all of them on the same back plane.
          float artX=hbLounge ? (abs(wn.z)>.65?-6.22:34.) : 4.96;
          vec2 art=vec2(back.x-artX,back.y-1.88);
          float rim=rBox(art,vec2(1.81,.77));
          float curtain=smoothstep(8.,10.,abs(back.x))*(1.-smoothstep(14.,16.,abs(back.x)));
          vec3 clothH=vec3(.35,.21,.129)*(.73+.23*cos(back.x*9.)+.1*slat);
          wall=mix(wall,clothH,curtain);
          if(rim < .26) {
            wall=mix(wall,vec3(.64,.34,.113),1.-smoothstep(.0,aa,rim));
            vec3 printH=mix(vec3(.96,.364,.104),vec3(.212,.449,.47),smoothstep(-.2,.89,art.y));
            printH+=vec3(1.,.69,.22)*(1.-smoothstep(.325,.325+aa,length(art-vec2(.68,.21))));
            float wave=art.y+.12+.13*sin(2.56*art.x);
            printH=mix(vec3(.034,.115,.127)+.05*cos(art.y*15.),printH,smoothstep(-aa,aa,wave));
            wall=mix(wall,max(vec3(.008),printH),1.-smoothstep(-.087,-.087+aa,rim));
          } else {
            float wide=hbLounge?4.23:3.52;
            vec2 niche=vec2(mod(back.x+.68*wide,wide)-.5*wide,back.y-1.56);
            float inset=1.-smoothstep(.0,aa,rBox(niche,vec2(.94,1.17)));
            vec3 plaster=mix(vec3(.033,.058,.056),vec3(.237,.136,.078),smoothstep(.04,1.21,niche.y));
            plaster+=vec3(.18,.091,.037)/(1.+dot(niche,niche)*4.);
            wall=mix(wall,plaster,inset*(1.-curtain));
          }
          wall=mix(wall,vec3(.44,.269,.122),smoothstep(2.85,2.85+aa,back.y));
          float spacing=hbLounge?7.54:9.8;
          vec2 pendant=vec2(mod(mid.x+1.34,spacing)-spacing*.5,mid.y-2.38);
          if(!hbLounge && abs(mid.x)<2.8)pendant=vec2(abs(mid.x)-1.79,mid.y-2.55);
          float cable=(1.-smoothstep(.009,.009+aa,abs(pendant.x)))*step(0.,pendant.y);
          wall=mix(wall,vec3(.118,.064,.04),cable);
          wall+=vec3(1.58,.97,.41)*((1.-smoothstep(.206,.206+aa,length(pendant)))+.22/(1.+dot(pendant,pendant)*5.));
          if (!hbLounge && abs(mid.x)<3.13) {
            float cap=1.-smoothstep(.049,.049+aa,abs(mid.y-1.14));
            vec3 stone=vec3(.43,.307,.194)*(.88+.12*cNoise(mid*vec2(1.2,8.)));
            wall=mix(stone,wall,smoothstep(1.11,1.11+aa,mid.y))+vec3(.81,.47,.194)*cap;
            float key=1.-smoothstep(.0,aa,rBox(vec2(mid.x,mid.y-1.83),vec2(1.64,.47)));
            vec2 faceH=fract(vec2(mid.x*3.,mid.y*4.))-.5;
            vec3 brassH=vec3(.136,.058,.024)+vec3(.49,.27,.113)*(1.-smoothstep(.107,.134+aa*3.,length(faceH)));
            wall=mix(wall,brassH,key);
            vec2 terminal=vec2(abs(mid.x)-1.41,mid.y-1.41);
            wall=mix(wall,vec3(.016,.039,.043),1.-smoothstep(.0,aa,rBox(terminal,vec2(.363,.211))));
          }else{
            vec2 chair=vec2(mod(fore.x+1.62,3.24)-1.62,fore.y-.51);
            float seat=rBox(chair,vec2(1.065,.325))-.125;
            vec3 cloth=mix(vec3(.027,.114,.132),vec3(.112,.239,.219),smoothstep(.048,.35,chair.y));
            wall=mix(wall,cloth,1.-smoothstep(.0,aa,seat));
            float table=rBox(vec2(abs(chair.x)-1.43,fore.y-.58),vec2(.21,.031));
            wall=mix(wall,vec3(.73,.424,.132),1.-smoothstep(.0,aa,table));
          }
          // Single tall planter in the lounge, clear of reception.
          float u=fore.x-(hbLounge?(-3.1):(-4.26));
          if(abs(u)<1.26) {
            float pot=1.-smoothstep(.0,aa,rBox(vec2(u,fore.y-.315),vec2(.18+.09*fore.y,.34)));
            wall=mix(wall,vec3(.53,.34,.194),pot);
            float blade=abs(1.06-fore.y+.43*abs(u)+.2*cos(7.*u));
            float crown=length(vec2(u*.87,(fore.y-1.16)*.92));
            float fern=(1.-smoothstep(.21,.21+aa,blade))*(1.-smoothstep(.53,.53+aa,crown));
            float stem=(1.-smoothstep(.021,.021+aa,abs(u)))*step(.58,fore.y)*step(fore.y,1.19);
            wall=mix(wall,vec3(.041,.115,.044),max(fern,stem));
          }
          shop=mix(wall,urbanHaze*.41+urbanSky*.14,.08+.71*pow(max(0.,1.-rt.z),4.));
        } else if (hbRoom && hbMarket) {
          // The back coolers are deeper than the wooden produce island.
          // Warm clerestory, cool glass, an aisle in front of the doors.
          vec2 org=vec2(dot(cityPos.xz+vec2(7859.8,8374.5),tg),cityPos.y);
          vec2 slope=rt.xy/max(.28,rt.z), rear=org+4.7*slope, island=org+1.7*slope;
          float aa=clamp(fw,.01,.21);
          float frame=1.-smoothstep(.036,.04+aa,abs(mod(rear.x+.64,1.28)-.64));
          float vents=1.-smoothstep(.023,.027+aa,abs(mod(rear.y,.39)-.195));
          vec3 chill=mix(vec3(.025,.054,.048),vec3(.19,.34,.34),smoothstep(.05,2.53,rear.y));
          chill=mix(chill,vec3(.053,.076,.062),max(frame,.84*vents));
          float canopy=smoothstep(2.33,2.38+aa,rear.y);
          vec3 color=mix(chill,vec3(.59,.33,.122),canopy);
          color+=vec3(.93,.62,.26)*(1.-smoothstep(.033,.068+aa,abs(rear.y-2.47)));
          float bin=1.-smoothstep(.0,aa,rBox(vec2(mod(island.x+1.65,3.3)-1.65,island.y-.53),vec2(1.23,.53)));
          vec3 fruit=mix(vec3(.71,.16,.027),vec3(.183,.34,.056),step(.5,fract(island.x*.73)));
          shop=mix(color,mix(vec3(.17,.067,.025),fruit,smoothstep(.82,.88+aa,island.y)),bin);
        } else if (hbRoom && cityPos.z < -8453.) {
          // Sol Nuevo. Anchor the check-in desk to the actual seven-metre
          // opening. At an oblique angle the key rack moves behind the
          // lettering while the brass bell stays on the closer ledge.
          vec2 rayO = rt.xy / max(.26,rt.z);
          vec2 office = vec2(dot(cityPos.xz + vec2(7847.25,8472.85),tg),cityPos.y);
          vec2 back = office+rayO*2.64, desk = office+rayO*.68;
          float aa = clamp(fw,.008,.14);
          float plank = .12 * (1.-smoothstep(.02,.09,aa)) * (.5+.5*cos(back.x*32.));
          vec3 wall = vec3(.37,.153,.065)+vec3(.28,.154,.056)*plank;
          vec2 rack = back-vec2(.99,1.81);
          float rim = rBox(rack,vec2(1.03,.512));
          vec2 square = fract((rack+vec2(1.,.48))*vec2(4.,4.16667))-.5;
          float pin = length(square*vec2(1.28,.8));
          vec3 hooks = vec3(.088,.043,.032)+vec3(.94,.48,.12)*
             (1.-smoothstep(.088,.191+aa*4.,pin))*(1.-smoothstep(.045,.119,aa));
          wall=mix(wall,vec3(.66,.34,.14),1.-smoothstep(.02,.02+aa,rim));
          wall=mix(wall,hooks,1.-smoothstep(-.047,-.047+aa,rim));
          vec2 clock=back-vec2(-3.48,2.12);
          float rClock=length(clock);
          wall=mix(wall,vec3(.051,.043,.038),1.-smoothstep(.298,.298+aa,rClock));
          float hand=min(rBox(clock-vec2(0.,.077),vec2(.012,.087)),rBox(clock-vec2(.054,0.),vec2(.077,.014)));
          wall=mix(wall,vec3(.86,.61,.33),smoothstep(-.01,aa,hand)*(1.-smoothstep(.24,.24+aa,rClock)));
          float gold=1.-smoothstep(.044,.044+aa,abs(back.y-2.62));
          wall+=vec3(1.36,.79,.32)*(gold+.23/(1.+pow(abs(back.y-2.62)*3.,2.)));
          float trim=1.-smoothstep(.036,.036+aa,abs(desk.y-1.055));
          shop=mix(vec3(.022,.14,.112),wall,smoothstep(1.,1.+aa,desk.y));
          vec2 bell=desk-vec2(1.21,1.092);
          float dome=max(-bell.y,length(bell*vec2(1.,1.23))-.119);
          shop=mix(shop,vec3(1.09,.608,.201),max(trim,1.-smoothstep(.0,aa,dome)));
          shop=mix(shop,urbanSky*.16+urbanHaze*.32,.055+.69*pow(1.-min(1.,rt.z),4.));
        } else if (hbRoom) {
          // One continuous set of counters across all panes. Coordinates
          // are local metres, independent of each pane's UVs or sill.
          vec2 offset = rt.xy / max(.26,rt.z);
          vec2 roomH=vec2(dot(cityPos.xz+vec2(7835.,8440.),tg),cityPos.y);
          vec2 back=roomH+offset*4.35, mid=roomH+offset*2.45, fore=roomH+offset*.91;
          float aa=clamp(fw,.012,.21);
          float grain=(1.-smoothstep(.035,.102,aa))*(.5+.5*cos(back.x*30.));
          vec3 wood=vec3(.17,.068,.032)+vec3(.075,.042,.024)*grain;
          // Pass-through, framed panels, steel service counter and a
          // suspended rail in front of the warm rear wall.
          vec2 passUV=vec2(mod(back.x+4.5,9.)-4.5,back.y-1.86);
          float pass=1.-smoothstep(.0,aa,rBox(passUV,vec2(2.53,.72)));
          vec3 steel=mix(vec3(.105,.088,.065),vec3(.61,.37,.215),smoothstep(-.31,.83,passUV.y));
          float cabinet=mod(floor(back.x*1.18),7.);
          steel*=1.-.63*(1.-smoothstep(-.04,aa,abs(passUV.y+.33)-.24))*step(3.5,cabinet);
          vec3 wall=mix(wood,steel,pass);
          float panel=1.-smoothstep(.0,aa,rBox(vec2(abs(passUV.x)-3.49,passUV.y-.28),vec2(.52,.59)));
          wall=mix(wall,mix(vec3(.09,.23,.18),vec3(.54,.19,.055),step(0.,passUV.x)),panel);
          wall=mix(wall,vec3(.28,.13,.057),smoothstep(2.8,2.8+aa,back.y));
          // Opaque shaded partition below the chrome worktop. Vary the
          // pendant spacing independently from the table pitch.
          float ledge=1.-smoothstep(.026,.073+aa,abs(mid.y-1.13));
          wall=mix(vec3(.083,.038,.023),wall,smoothstep(1.,1.+aa,mid.y));
          wall+=vec3(1.08,.73,.38)*ledge;
          vec2 lamp=vec2(mod(mid.x+1.69,3.38)-1.69,mid.y-2.64);
          // The row further back hangs from a dark cord. Leave the
          // 3D lamps in front on their own spacing, under the eave.
          float wire=(1.-smoothstep(.006,.006+aa,abs(lamp.x)))*step(.08,lamp.y);
          wall=mix(wall,vec3(.037,.025,.018),wire*min(1.,.018/aa));
          float shade=1.-smoothstep(.0,aa,rBox(lamp,vec2(.246-.066*lamp.y,.095)));
          wall+=vec3(1.55,.91,.42)*(shade+.17/(1.+dot(lamp,lamp)*5.6));
          {
            // Seated profiles face into their tables. A shared neck
            // joins the jaw to the shoulder even at close range.
            float bay=floor(fore.x/2.57), ux=mod(fore.x,2.57)-1.285;
            float seat=cHash(vec2(bay,12.)), dir=mix(-1.,1.,step(.48,seat));
            float seated=step(.33,fract(seat*4.));
            // The order counter has one attendant behind the left
            // sliding pane. Their head, shoulder and cap move with the
            // same pose as the booth guests. Use the actual ray into
            // the recess so the body passes behind the door jamb.
            if(serviceH){
              ux=-(cityPos.z+8431.14+offset.x*.62)-.65;
              fore.y=cityPos.y+offset.y*.62-.26;
              seat=.48;
              dir=1.;
              seated=1.;
            }
            float closeH=1.-smoothstep(.036,.098,aa);
            float clockH=urbanClock*urbanMotion;
            float nod=0.;
            if(seated>.5 && closeH>0. && urbanMotion>.5){
              float phase=clockH*(.97+.52*seat)+seat*37.;
              float pulse=max(0.,sin(phase));
              nod=closeH*pulse*pulse*(.5+.5*sin(3.46*phase));
            }
            // A slight lean anchored at the table and a nod. Both
            // coordinates are in booth space so the window frame can
            // occlude the customer as the camera passes.
            vec2 person=vec2(ux*dir+.65,fore.y-1.44+.13*seat);
            person.x-=(.055*nod+.065*(seat-.5))*smoothstep(-.42,.03,person.y);
            person.y+=.032*nod;
            float cutH=fract(seat*8.27+.08);
            float hair=length((person+vec2(.03,-.043))*vec2(1.,.92))-.115-.019*cutH;
            if (cutH<.29) hair=min(hair,length(person+vec2(.149,-.124))-.067);
            else if(cutH>.64)hair=min(hair,rBox(person+vec2(.108,.072),vec2(.049,.148))-.012);
            float jaw=rBox(person-vec2(.022,-.032),vec2(.087,.095));
            float neck=rBox(person+vec2(.025,.156),vec2(.065,.097));
            float faceH=min(min(jaw,neck),length(person-vec2(.105,-.03))-.037);
            float shoulder=length((person+vec2(.054,.481))*vec2(.84,.61))-.203;
            vec3 shirt=mix(vec3(.019,.072,.086),vec3(.19,.046,.018),seat);
            if(cutH>.68)shirt=vec3(.027,.128,.109);
            if(cutH<.14)shirt=vec3(.234,.145,.068);
            if(serviceH)shirt=vec3(.025,.18,.16);
            vec3 figure=mix(shirt,vec3(.25,.091,.038),step(faceH,.0));
            figure=mix(figure,vec3(.043,.021,.014),step(hair,.0)*step(person.x,.039+person.y*.71));
            wall=mix(wall,figure,(1.-smoothstep(-.01,aa,min(faceH,min(shoulder,hair))))*seated);
            // Warm rim light, ear and short sleeve on the near profile.
            if(seated>.5 && closeH>0.){
              float ear=length(person+vec2(.009,.017));
              float sleeve=rBox(person+vec2(-.043,.349),vec2(.064,.121))-.024;
              wall=mix(wall,shirt*1.47,(1.-smoothstep(.0,aa,sleeve))*closeH);
              wall=mix(wall,vec3(.43,.167,.076),(1.-smoothstep(.021,.021+aa,ear))*closeH);
              float rimH=(1.-smoothstep(.0,.014+aa,abs(hair)))*step(hair,.0);
              wall+=vec3(.117,.062,.032)*rimH*smoothstep(.052,.173,person.y)*closeH;
              float brow=length((person-vec2(.072,.011))*vec2(.69,1.));
              wall=mix(wall,vec3(.019,.016,.015),closeH*(1.-smoothstep(.006,.006+aa,brow)));
              if(serviceH){
                float cap=max(abs(person.x+.02)-.114+.16*person.y,abs(person.y-.128)-.053);
                float brim=rBox(person-vec2(.031,.09),vec2(.152,.013));
                wall=mix(wall,vec3(.88,.65,.37),closeH*(1.-smoothstep(.0,aa,min(cap,brim))));
              }
              vec2 elbow=person-vec2(.109,-.433);
              float cuff=rBox(elbow,vec2(.078,.045));
              wall=mix(wall,shirt,(1.-smoothstep(.0,aa,cuff))*closeH);
            }
            float booth=1.-smoothstep(.96,1.0+aa,fore.y+.093*abs(ux));
            vec3 vinyl=mix(vec3(.085,.019,.013),vec3(.45,.056,.027),smoothstep(.35,1.01,fore.y));
            vec2 cup=vec2(ux*dir+.31,fore.y-1.004);
            float table=rBox(vec2(ux,fore.y-.899),vec2(.47,.041));
            float mug=max(1.-seated,rBox(cup,vec2(.051,.088)));
            shop=mix(mix(wall,vinyl,booth),vec3(.77,.51,.29),1.-smoothstep(.0,aa,min(table,mug)));
            if(serviceH)shop=mix(wall,steel*.55,booth);
            if(!serviceH && seated>.5 && closeH>0. && abs(cup.x)<.19){
              float handle=abs(length((cup-vec2(-.056,.014))*vec2(1.19,1.))-.037);
              shop=mix(shop,vec3(.89,.673,.417),closeH*(1.-smoothstep(.008,.008+aa,handle)));
              float wisp=cup.y-.087;
              if(wisp>0. && wisp<.32 && seat>.35){
                float plume=sin(wisp*20.-clockH*2.3+seat*29.);
                float steam=1.-smoothstep(.006,.045+aa,abs(cup.x-wisp*.21*plume));
                shop+=vec3(.45,.347,.226)*closeH*steam*(1.-smoothstep(.06,.32,wisp));
              }
            }
          }
          float windowF=pow(1.-min(1.,rt.z),4.);
          shop=mix(shop,urbanHaze*.43+urbanSky*.11,.05+.67*windowF);
        }
        if (hbRoom) {
          if(serviceH)
            bars = 1.-smoothstep(.012,.012+fw,min(side,min(p.y,wh-p.y)));
          float hazeR=smoothstep(55.,99.,length(vViewPosition));
          harborRoom=mix(shop*.59+vec3(.007,.013,.019),vec3(.12,.093,.073),hazeR);
        }
        if (urbanHarbor && !shopF) {
          vec2 rangeH = abs(cityPos.xz + vec2(7879.2,8413.75));
          float blendH = 1. - smoothstep(150.,183.,max(rangeH.x,rangeH.y));
          // The horizon and the lighter sky above it in unlit glass.
          // Darkened rooms should retain both the jamb and the mullion.
          vec3 skyH = mix(vec3(.011,.012,.018),urbanHaze*.39+vec3(.024,.032,.047),smoothstep(-.08,.27,ray.y));
          shop += blendH * skyH * (.57 + 2.53 * pow(max(0.,1. - rt.z),5.));
        }`;

export const HARBOR_FINISH = STREETS_CLOSED ? '' : /* glsl */ `
      // Local material response in world metres. Restrict the finish to
      // this surveyed area. The original sky and lighting own the distance.
      vec2 orange = abs(cityPos.xz - vec2(-7879.2,-8413.75));
      float coastal = urbanHarbor ? 1. - smoothstep(150.,183.,max(orange.x,orange.y)) : 0.;
      // The ground grid blends grass into straw. Its golden patches can
      // miss the green-channel test above and reflect shop lights like
      // asphalt. Use the grid's own level and paving attributes instead.
      // Only the subsequent mirror reads this mask. Keep lane paint,
      // kerbs, hardstand and driveways on their existing wet response.
      if (coastal > 0. && urbanWet > .0 && urbanDetail && urbanRetro < .5 &&
          ground > .5 && abs(cityNor.y) > .8 && street.x <= .0) {
        if (street.x == .0 && street.y == .0 && citySkin < .5 && abs(street.z+.10) < .001) {
          grass = max(grass,coastal);
        } else if (abs(street.z+.050) < .001 || abs(street.z+.084) < .001) {
          // Broom-finished walks absorb the film between the wetter
          // hollows. Anchor the variation to metres, not image pixels.
          float hollows = smoothstep(.36,.76,cNoise(cityPos.xz*.61));
          grass = max(grass,coastal*(.89-.33*hollows));
        }
      }
      // Cometa's existing warm strip runs under the east visor. Only
      // the service recess, ledge and its apron receive the reflected
      // light. Fold the noon shade and night spill into this material.
      if (coastal > 0. && urbanDetail && urbanRetro < .5 && cityPos.y < 2.75 &&
          cityPos.x > -7823.25 && cityPos.x < -7820. && abs(cityPos.z+8430.8) < 3.6) {
        vec2 hatch = cityPos.xz+vec2(7822.8,8428.3);
        float uH = -hatch.y-.01271*hatch.x;
        float dH = hatch.x-.01271*hatch.y;
        float edgeH = abs(uH-2.515);
        float underH = (1.-smoothstep(2.13,2.86,edgeH))*
             (1.-smoothstep(2.28+.283*dH,2.43+.283*dH,cityPos.y));
        float lampH = (1.-smoothstep(1.36,2.94,edgeH))*
             (1.-smoothstep(.25,2.21,abs(dH-.54)));
        float nearH = 1.-smoothstep(16.,43.,length(vViewPosition));
        float darkH = 1.-smoothstep(.02,.79,urbanDay);
        float shadeH = (1.-smoothstep(.86,1.34,dH))*underH;
        outgoingLight *= 1.-.36*urbanDay*nearH*shadeH;
        vec3 spillH = vec3(.161,.088,.039)*(.21+max(.0,cityNor.y)*.45+
          .79*smoothstep(.12,2.52,cityPos.y));
        outgoingLight += spillH*darkH*nearH*lampH*underH;
        // Scored concrete beneath the hatch. Keep the shadow at the toe
        // and filter the shallow saw cuts as the camera recedes.
        if(cityPos.y < .04 && cityNor.y > .8 && dH > .0){
          vec2 apronH=vec2(uH-.84,dH);
          vec2 seamH=abs(fract(apronH/1.34+.5)-.5)*1.34;
          float filterH=.006+.0019*length(vViewPosition);
          float cutH=(1.-smoothstep(.005,.005+filterH,min(seamH.x,seamH.y)))*.014/(.014+filterH);
          float toeH=1.-smoothstep(.03,.48,dH);
          float wearH=cNoise(apronH*4.23)-.5;
          float padH=(1.-smoothstep(2.,2.22,dH))*(1.-smoothstep(3.8,4.52,abs(apronH.x)));
          outgoingLight*=1.+nearH*padH*(.21*wearH-.62*cutH-.54*toeH);
        }
      }
      // Surface colour used to disappear with the daytime atlas. Retain
      // a low frequency wear pattern on dry paving after sundown, without
      // binding a texture at night. Work in local metres for stability.
      if (urbanDetail && urbanRetro < .5 && coastal > 0. && ground > .5 && urbanDay < .995 && abs(cityNor.y) > .72) {
        vec2 lot = cityPos.xz + vec2(7879.2,8413.75);
        float fade = (1. - smoothstep(27.,64.,length(vViewPosition))) * coastal * (1. - urbanDay);
        if (fade > .001) {
          float wear = cNoise(lot * mat2(.39,.13,-.15,.26));
          float grit = (cNoise(lot * 4.13) - .5) * (1. - smoothstep(16.,32.,length(vViewPosition)));
          float dark = .81 + .32 * wear + .23 * grit;
          // Contraction joints set out in 1.5 m squares on the motel
          // approach. Widen the filter with distance and conserve coverage.
          if (lot.x > 17.69 && lot.x < 40.25 && lot.y > -57.91 && lot.y < -42.) {
            vec2 joint = abs(fract((lot - vec2(17.69,-57.91))/1.5+.5)-.5)*1.5;
            vec2 footprint = clamp(fwidth(lot),.009,.5);
            vec2 gap = (1. - smoothstep(vec2(0.),footprint+.014,joint))*.017/(.017+footprint);
            dark *= 1. - .64 * max(gap.x,gap.y);
          }
          // Two soft-edged spills from the actual ground-floor glazing.
          // Keep the lamps at the sign separate. Cool light at the edges.
          vec2 entry = max(abs(lot - vec2(30.8,-26.2)) - vec2(.4,9.1),vec2(0.));
          vec2 lobby = max(abs(lot - vec2(31.3,-58.2)) - vec2(3.1,.4),vec2(0.));
          float pool = 1. / (1. + .12 * dot(entry,entry)) + .9 / (1. + .155 * dot(lobby,lobby));
          vec3 tint = mix(vec3(.0036,.0037,.0084),vec3(.17,.075,.025),min(1.,pool));
          float sheen = .42 + .58 * wear;
          vec3 apron = (outgoingLight + tint * sheen * (1. - urbanWet * .73)) * dark;
          outgoingLight = mix(outgoingLight,apron,fade);
        }
      }
      if (coastal > 0. && abs(cityNor.y) < .48 && street.z > .12 && glass < .5 && glow < .015) {
        float warm = 1. - smoothstep(0.1,0.81,urbanDay);
        float mask = 1. - smoothstep(11.,39.,length(vViewPosition));
        // Only the surveyed palm shafts carry skin 2 without paving.
        // Use the existing grain in long fibres and skip floor shadows.
        bool bark = urbanDetail && urbanRetro < .5 && street.x == 0. && abs(citySkin-2.) < .25;
        float slab = bark ? .5 : fract((street.z - .11)/3.19);
        float shade = 1. - .21 * smoothstep(.78,1.,slab);
        float tooth = 0.;
        if (urbanDetail && mask > 0. && urbanRetro < .5) {
          vec2 face = vec2(cityPos.x * .91 + cityPos.z * .86, cityPos.y);
          vec2 grain = bark ? vec2(32.,4.) : vec2(12.);
          tooth = (cNoise(face*grain)-.5)*(bark ? .37 : .15)*mask;
          float stain = 1. - smoothstep(0.,.64,cityPos.y);
          shade *= 1. - stain*(.18+.08*cNoise(face*3.));
        }
        vec3 bounce = vec3(.023,.011,.004) * warm * (.4+.6*(1. - slab));
        outgoingLight = mix(outgoingLight,outgoingLight * (shade + tooth) + bounce,coastal * (bark ? smoothstep(.12,.31,street.z) : 1.));
      }`;

export const HARBOR_GLINT = STREETS_CLOSED ? '' : /* glsl */ `
            // Without a planar mirror, project the two luminous sign
            // positions onto the viewer's wet street ray. No skyline
            // streaks through the gap between them.
            if (coastal > 0.) {
              vec2 axis = normalize(rel.xz + vec2(.00001));
              vec2 a = vec2(-7855.7,-8439.32)-urbanCam.xz;
              vec2 b = vec2(-7845.54,-8465.42)-urbanCam.xz;
              vec2 ortho = vec2(axis.y,-axis.x);
              vec2 u = abs(vec2(dot(a,ortho),dot(b,ortho)));
              vec2 v = vec2(dot(a,axis),dot(b,axis));
              vec2 response = (1. - smoothstep(vec2(0.),vec2(4.2,3.1),u)) *
                smoothstep(vec2(0.),vec2(3.),v - length(rel.xz));
              float scatter = .2 + .8 * cNoise(cityPos.xz*vec2(1.91,3.25));
              vec3 glimmer = vec3(1.1,.56,.18)*response.x + vec3(.2,.66,.58)*response.y;
              vec3 lowSky = urbanHaze * (.74 - .48*smoothstep(0.,.42,e));
              refl = mix(refl, lowSky + scatter*(glimmer + vec3(.39,.19,.066)*streak),coastal);
            }`;
