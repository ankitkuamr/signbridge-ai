import os
from PIL import Image

image_path = r"C:\Users\ankit\.gemini\antigravity-ide\brain\5c8add8d-31b5-4f8d-99f6-442e1d6153c2\.user_uploaded\media_1789900662023.png"
output_dir = r"c:\Users\ankit\OneDrive\Desktop\Sign-bridge-develop\Sign-bridge-develop\frontend\public\asl"
os.makedirs(output_dir, exist_ok=True)

img = Image.open(image_path)
width, height = img.size

cols = 9
cell_w = width / cols
row_tops = [0, 205, 408]
crop_height = 130
last_row_offset = 42

letters = [
    'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I',
    'J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R',
    'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z'
]

for row, row_top in enumerate(row_tops):
    row_letters = letters[row * cols:(row + 1) * cols]
    row_offset = last_row_offset if row == 2 else 0

    for col, letter in enumerate(row_letters):
        left = row_offset + col * cell_w
        right = left + cell_w
        crop_img = img.crop((left, row_top, right, row_top + crop_height))
        crop_img.save(os.path.join(output_dir, f"{letter}.png"))
        print(f"Saved {letter}.png")
