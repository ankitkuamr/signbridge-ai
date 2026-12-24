import os
import string
import requests
import json

output_dir = r"c:\Users\ankit\OneDrive\Desktop\Sign-bridge-develop\Sign-bridge-develop\frontend\public\asl"
os.makedirs(output_dir, exist_ok=True)

headers = {
    'User-Agent': 'SignBridgeApp/1.0 (contact@example.com)'
}

for letter in string.ascii_uppercase:
    title = f"File:Sign_language_{letter}.svg"
    url = f"https://en.wikipedia.org/w/api.php?action=query&titles={title}&prop=imageinfo&iiprop=url&format=json"
    
    try:
        response = requests.get(url, headers=headers)
        data = response.json()
        pages = data.get("query", {}).get("pages", {})
        
        for page_id, page_info in pages.items():
            if "imageinfo" in page_info:
                image_url = page_info["imageinfo"][0]["url"]
                
                img_data = requests.get(image_url, headers=headers).content
                with open(os.path.join(output_dir, f"{letter}.svg"), 'wb') as handler:
                    handler.write(img_data)
                print(f"Downloaded {letter}.svg")
            else:
                print(f"Could not find image url for {letter} in {page_info}")
    except Exception as e:
        print(f"Failed to download {letter}: {e}")
