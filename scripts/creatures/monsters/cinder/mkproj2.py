# python3 mkproj2.py : makes proj2.py = the kit's proj.py plus the Cinder's own back and sides (the picture only shows its front)
import os; s = open(os.environ['AI'] + '/proj.py').read(); old = 'R = c * wt + m * (1 - wt)\n'; assert old in s
new = open(os.path.dirname(os.path.abspath(__file__)) + '/back_layer.py').read(); open(os.path.dirname(os.path.abspath(__file__)) + '/proj2.py', 'w').write(s.replace(old, new))
