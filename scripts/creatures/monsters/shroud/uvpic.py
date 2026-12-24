import sys, numpy as np,cv2; u=np.load(sys.argv[1]).reshape(-1,3,2); im=np.zeros((1024,1024,3),np.uint8); np.random.seed(1)
for t in u: cv2.fillConvexPoly(im,(t*[1024,-1024]+[0,1024]).astype(np.int32),tuple(int(x) for x in np.random.randint(60,255,3)))
cv2.imwrite(sys.argv[2],im)
