import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from PIL import Image, ImageChops
from rig import render_frame
from render import demo_mouth, render


class SampleTest(unittest.TestCase):
    def test_frames_have_motion_and_expected_dimensions(self):
        first = render_frame(0, 0, (180, 320))
        second = render_frame(1, 0.8, (180, 320))
        self.assertEqual(first.size, (180, 320))
        self.assertIsNotNone(ImageChops.difference(first, second).getbbox())
        self.assertEqual(demo_mouth(0), 0)

    def test_occluder_is_composited(self):
        bg = Image.new('RGB', (180, 320), 'white')
        fg = Image.new('RGBA', (180, 320), (255, 0, 0, 255))
        self.assertEqual(render_frame(0, 0, (180, 320), bg, fg).getpixel((90, 160)), (255, 0, 0))

    def test_render_and_existing_output_protection(self):
        with tempfile.TemporaryDirectory() as directory:
            output = Path(directory) / 'test.mp4'
            render(output, 180, 320, .2, 5)
            data = output.read_bytes()
            self.assertIn(b'ftyp', data[:32])
            with self.assertRaises(FileExistsError):
                render(output, 180, 320, .2, 5)
            self.assertEqual(output.read_bytes(), data)
            with self.assertRaises(ValueError):
                render(Path(directory) / 'bad.mp4', 181, 320, 1, 30)


if __name__ == '__main__':
    unittest.main()
