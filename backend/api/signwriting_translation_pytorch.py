from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

try:
    import torch
    from signwriting_translation.bin import load_sockeye_translator, tokenize_spoken_text, translate
except Exception as exc:  # pragma: no cover - handled at runtime if PyTorch DLLs are blocked
    torch = None
    load_sockeye_translator = None
    tokenize_spoken_text = None
    translate = None
    signwriting_import_error = exc
else:
    signwriting_import_error = None

router = APIRouter()

class TextRequest(BaseModel):
    text: str

@router.post("/translate_signwriting")
async def translate_signwriting(request: TextRequest):
    if load_sockeye_translator is None or tokenize_spoken_text is None or translate is None:
        raise HTTPException(
            status_code=503,
            detail=(
                "SignWriting translation is unavailable in this environment. "
                f"Import failed: {signwriting_import_error}"
            ),
        )

    text = (request.text or "").strip()
    if not text:
        raise HTTPException(status_code=400, detail="Text is required for SignWriting translation.")

    try:
        model_path = "sign/sockeye-text-to-factored-signwriting"
        spoken_language = "en"
        signed_language = "ase"

        translator, tokenizer_path = load_sockeye_translator(model_path)
        tokenized_text = tokenize_spoken_text(text)
        model_input = f"${spoken_language} ${signed_language} {tokenized_text}"
        outputs = translate(translator, [model_input])
        return {"signwriting": outputs[0]}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Translation failed: {str(e)}")
