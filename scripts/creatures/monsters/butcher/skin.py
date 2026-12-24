# joints_s.json -> spare.json (the skin of jaw, fingers, belly, apron; blade and head in one piece) ; joints.json
import json
J=json.load(open('joints_s.json')); m=lambda a,b,t:[a[i]*(1-t)+b[i]*t for i in range(3)]
ex={k:J.pop(k) for k in [k for k in J if k.startswith('x_')]}; json.dump(J,open('joints.json','w'),indent=1)
lip,waist,hem,th=ex['x_lip'],ex['x_waist'],ex['x_hem'],J['hip_l']
C={'jaw':{'r':[.095,.13],'root':.2,'planes':[[lip,[0,-.25,-1],.035],[m(J['neck'],J['head'],.35),[0,-1,.35],.06]],'joined':False},
 'fingers_l':{'r':[.10,.18],'root':.3},
 'belly':{'r':[.13,.27],'seg':[m(J['belly0'],J['belly1'],.35),J['belly1']],'root':0,'planes':[[[0,0,waist[2]+.035],[0,0,1],.07]],'joined':False},
 'apron':{'r':[.30,.36],'seg':[J['apr0'],J['apr1']],'root':.55,'planes':[[[0,th[1]-.01,0],[0,-1,0],.12],[[0,0,hem[2]-.012],[0,0,1],.02]],'joined':False},
 '_islands':[[[ex['x_blade'][0]-.3,ex['x_blade'][0]+.2,ex['x_blade'][1]-.35,ex['x_blade'][1]+.35,-.05,1.0],'hand_r']]}
json.dump(C,open('spare.json','w'),indent=1)
