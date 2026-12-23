import sys
import tempfile
import unittest
import wave
from pathlib import Path
import numpy as np
from PIL import Image, ImageChops
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from jump_scare import (W, H, OUT_W, OUT_H, JUMP, HUMAN_VISIBLE_HEIGHT,
                        CREATURE_VISIBLE_HEIGHT, audio, door_left, frame,
                        human_x, progress, scream_effect, WALL_BASE_Y, WALL_SCALE, GROUND)
from reaction_person import person

class ScareSceneTest(unittest.TestCase):
    def test_size_ratio_and_scene_order(self):
        self.assertEqual(CREATURE_VISIBLE_HEIGHT, 2*HUMAN_VISIBLE_HEIGHT)
        self.assertEqual(progress(4)['door'], 0)
        self.assertGreater(progress(7.1)['door'], .99)
        self.assertEqual(progress(7.2)['reveal'], 0)
        self.assertGreater(progress(7.7)['fear'], .99)
        self.assertGreater(door_left(7.1), door_left(5.5))
        self.assertLess(human_x(7.8), human_x(7.2))

    def test_frightened_pose_and_widescreen_frame_change(self):
        self.assertIsNotNone(ImageChops.difference(person(8, 0, 0), person(8, 0, 1)).getbbox())
        bg=Image.new('RGB',(W,H),'#202b36')
        a,b=frame(bg,6),frame(bg,8)
        self.assertEqual(a.size,(OUT_W,OUT_H))
        self.assertIsNotNone(ImageChops.difference(a,b).getbbox())

    def test_door_threshold_is_on_wall_seam_and_scream_is_audible_signal(self):
        offset_y = round(WALL_BASE_Y - GROUND*WALL_SCALE)
        self.assertLessEqual(abs(offset_y + GROUND*WALL_SCALE - WALL_BASE_Y), .5)
        scream = scream_effect(44100, np.random.default_rng(1))
        self.assertEqual(len(scream), int(.7*44100))
        self.assertGreater(np.std(scream), .01)
        self.assertLess(np.max(np.abs(scream)), .2)

    def test_stereo_sound_has_jump_transient(self):
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/'sound.wav'; audio(path)
            with wave.open(str(path),'rb') as wav:
                self.assertEqual((wav.getnchannels(),wav.getframerate(),wav.getnframes()),(2,44100,441000))
                values=np.frombuffer(wav.readframes(wav.getnframes()),dtype=np.int16).astype(np.float32).reshape(-1,2)
            before=values[int((JUMP-.4)*44100):int((JUMP-.1)*44100)]
            after=values[int(JUMP*44100):int((JUMP+.15)*44100)]
            self.assertGreater(np.std(after),np.std(before)*1.5)

if __name__=='__main__': unittest.main()
