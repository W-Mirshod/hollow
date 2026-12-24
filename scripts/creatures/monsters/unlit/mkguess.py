# the joints read off design.png (pixels), and which way through the body each lies (0 front skin, 1 back)
import json
px=dict(pelvis=[492,588,.6],spine1=[492,548,.6],spine2=[492,455,.72],spine3=[492,372,.74],neck=[492,292,.6],head=[492,226,.62],headtop=[492,44,.5],
 clav_l=[522,304,.55],shoulder_l=[592,305,.5],elbow_l=[702,466,.5],wrist_l=[814,588,.5],handtip_l=[838,768,.5],
 clav_r=[462,304,.55],shoulder_r=[393,305,.5],elbow_r=[288,470,.5],wrist_r=[177,594,.5],handtip_r=[150,776,.5],
 hip_l=[553,612,.5],knee_l=[562,868,.5],ankle_l=[578,1125,.55],ball_l=[606,1200,.3],hip_r=[431,612,.5],knee_r=[418,868,.5],ankle_r=[391,1125,.55],ball_r=[358,1200,.3],
 root2_l=[582,412,.5],elbow2_l=[618,516,.5],wrist2_l=[696,655,.5],tip2_l=[697,800,.5],root2_r=[404,412,.5],elbow2_r=[365,518,.5],wrist2_r=[292,655,.5],tip2_r=[302,812,.5],
 lipa_l=[528,165,.60],lipb_l=[514,165,.05],lipa_r=[456,165,.60],lipb_r=[470,165,.05])
exec(open('joints0.py').read().split('B=[')[1].join(['B=[','']).split("J['_opt']")[0]) if False else None
B=[('pelvis','pelvis','spine1',None),('spine_01','spine1','spine2','pelvis'),('spine_02','spine2','spine3','spine_01'),('spine_03','spine3','neck','spine_02'),('neck_01','neck','head','spine_03'),('Head','head','headtop','neck_01')]
for s in 'lr':
    B+=[(f'clavicle_{s}',f'clav_{s}',f'shoulder_{s}','spine_03'),(f'upperarm_{s}',f'shoulder_{s}',f'elbow_{s}',f'clavicle_{s}'),(f'lowerarm_{s}',f'elbow_{s}',f'wrist_{s}',f'upperarm_{s}'),(f'hand_{s}',f'wrist_{s}',f'handtip_{s}',f'lowerarm_{s}'),
        (f'arm2_upper_{s}',f'root2_{s}',f'elbow2_{s}','spine_02'),(f'arm2_lower_{s}',f'elbow2_{s}',f'wrist2_{s}',f'arm2_upper_{s}'),(f'lip_{s}',f'lipa_{s}',f'lipb_{s}','Head'),
        (f'thigh_{s}',f'hip_{s}',f'knee_{s}','pelvis'),(f'calf_{s}',f'knee_{s}',f'ankle_{s}',f'thigh_{s}'),(f'foot_{s}',f'ankle_{s}',f'ball_{s}',f'calf_{s}')]
# read off slices of the body (metres): the second pair grows out of the back corners of the ribcage
ab=dict(root2_l=[.148,.012,1.585],root2_r=[-.137,.016,1.585],shoulder_l=[.186,-.084,1.715],shoulder_r=[-.175,-.078,1.715],lipa_l=[.072,-.135,1.985],lipa_r=[-.061,-.135,1.985])
json.dump(dict(px=px,abs=ab,opt=dict(bones=B,r=.12,blur=.02,blur_iters=2,heat_proxy=60000,proxy_merge=.003,island_min=.03)),open('w/joints_guess.json','w'),indent=1)
# boxes round the four hands (metres) for the light mesh's budget
k=2.2/1185; b=lambda u0,u1,v0,v1:[(u0-492)*k,(u1-492)*k,(1225-v1)*k,(1225-v0)*k]
json.dump([b(110,205,575,800),b(255,325,640,835),b(665,735,640,820),b(780,875,565,795)],open('w/hands.json','w'))
