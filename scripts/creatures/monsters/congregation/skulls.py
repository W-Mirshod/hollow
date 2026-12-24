import json,sys
S=[(284,300,'spare_head_c'),(362,270,'clavicle_r'),(388,205,None),(436,327,'spare_head_a'),(390,380,None),(556,345,'spare_head_b'),(620,300,None),(593,222,None),(635,382,None),(655,440,None),(697,335,'upperarm_l'),(240,360,'upperarm_r'),(246,480,'upperarm_r'),(730,482,'upperarm_l'),(572,565,None),(478,570,None),(366,915,'calf_r'),(643,915,'calf_l')]
if sys.argv[1]=='pts':
    P=json.load(open('points.json'))
    for i,(u,v,b) in enumerate(S): P[f's{i}']=[u,v,.5,.045]
    json.dump(P,open('points_s.json','w'))
else:
    J=json.load(open('joints_s.json')); sol=[]
    for i,(u,v,b) in enumerate(S):
        p=J[f's{i}']; sol.append([p,.085,.15,b,[.8,1.1,1.15]])
    h=J['head']; 
    C={'jaw':{'r':[.075,.12],'root':.25,'seg':[J['jaw0'],J['jaw1']],'below':[[(J['jaw0'][0]+J['jaw1'][0])/2,J['jaw1'][1],(J['jaw1'][2]*.62+J['jaw0'][2]*.38)],[0,-.35,-1],.05],'joined':False},
     'fingers_l':{'r':[.12,.2],'root':.3},'fingers_r':{'r':[.12,.2],'root':.3},
     'spare_arm_l':{'r':[.035,.06],'root':.5},'spare_arm_r':{'r':[.035,.06],'root':.5},
     'spare_head_a':{'r':[.06,.12],'root':.45},'spare_head_b':{'r':[.06,.12],'root':.45},'spare_head_c':{'r':[.065,.13],'root':.45},'_solid':sol}
    json.dump(C,open('spare.json','w'),indent=1)
