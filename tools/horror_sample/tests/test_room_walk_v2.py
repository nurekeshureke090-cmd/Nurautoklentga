import math
import sys
import tempfile
import unittest
import wave
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from room_walk_v2 import (CYCLE, WIDTH, HEIGHT, OUTPUT_WIDTH, OUTPUT_HEIGHT,
                          SPEED, SPRITE_SCALE, foot_pose, frame, sound)


class RoomWalkV2Test(unittest.TestCase):
    def test_stance_foot_stays_in_place_in_world_space(self):
        # During stance, translation of the body cancels the local foot movement.
        world = [SPEED*t + SPRITE_SCALE*foot_pose(t, 0)[0] for t in (.03,.1,.2,.3,.4)]
        self.assertLess(max(world)-min(world), 1e-6)
        self.assertTrue(all(foot_pose(t, 0)[1] == 0 for t in (.03,.1,.2,.3,.4)))
        self.assertGreater(foot_pose(.68, 0)[1], 10)

    def test_video_frames_have_motion_and_size(self):
        bg = Image.new('RGB', (WIDTH, HEIGHT), '#263442')
        a, b = frame(bg, 0), frame(bg, 1)
        self.assertEqual(a.size, (OUTPUT_WIDTH, OUTPUT_HEIGHT))
        self.assertIsNotNone(ImageChops.difference(a, b).getbbox())

    def test_stereo_audio_and_step_times(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory)/'sound.wav'
            times = sound(path, duration=2)
            self.assertTrue(all(math.isclose(b-a, CYCLE/2) for a,b in zip(times,times[1:])))
            with wave.open(str(path), 'rb') as w:
                self.assertEqual((w.getnchannels(),w.getframerate()), (2,44100))
                data = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16)
            self.assertEqual(len(data), 2*44100*2)
            self.assertGreater(np.max(np.abs(data)), 1000)

if __name__ == '__main__': unittest.main()
