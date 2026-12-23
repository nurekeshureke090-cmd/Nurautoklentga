import math
import sys
import tempfile
import unittest
import wave
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from room_walk import CYCLE, WIDTH, HEIGHT, frame, sound


class WalkingStudyTest(unittest.TestCase):
    def test_walking_frames_change_and_are_widescreen(self):
        bg = Image.new('RGB', (WIDTH, HEIGHT), '#293039')
        a, b = frame(bg, 0), frame(bg, 1)
        self.assertEqual(a.size, (960, 540))
        self.assertIsNotNone(ImageChops.difference(a, b).getbbox())

    def test_audio_is_non_silent_and_step_timing_regular(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory)/'sound.wav'
            times = sound(path, duration=2)
            self.assertGreater(len(times), 2)
            self.assertTrue(all(math.isclose(b-a, CYCLE/2) for a,b in zip(times,times[1:])))
            with wave.open(str(path), 'rb') as w:
                self.assertEqual(w.getframerate(), 44100)
                data = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16)
            self.assertEqual(len(data), 2*44100)
            self.assertGreater(np.max(np.abs(data)), 1000)
            self.assertGreater(np.std(data[20000:30000]), 100)


if __name__ == '__main__': unittest.main()
