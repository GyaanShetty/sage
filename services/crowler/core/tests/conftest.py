import os
import sys
from pathlib import Path

# Make `app` importable and isolate test data from real user data.
ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
os.environ.setdefault("MM_DATA_DIR", str(ROOT / ".test-data"))
