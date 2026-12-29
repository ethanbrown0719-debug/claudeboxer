# Folders shared by the art and sound scripts.
#   ROOT  the game (this repository)
#   WORK  downloads (WORK/dl) and intermediate results (WORK/work); set LINEAL_WORK, or it is .work in the repository
import os
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
WORK = os.path.abspath(os.environ.get('LINEAL_WORK') or os.path.join(ROOT, '.work'))
