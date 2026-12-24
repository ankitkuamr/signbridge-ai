import os
import shutil
from typing import List
from dotenv import load_dotenv
import json

# Load environment variables from .env file
load_dotenv(override=True)

# Ensure ffmpeg is in PATH
def _setup_ffmpeg() -> None:
    if not shutil.which("ffmpeg"):
        try:
            import imageio_ffmpeg
            ffmpeg_exe = imageio_ffmpeg.get_ffmpeg_exe()
            ffmpeg_dir = os.path.dirname(ffmpeg_exe)
            standard_ffmpeg = os.path.join(ffmpeg_dir, "ffmpeg.exe" if os.name == "nt" else "ffmpeg")
            if not os.path.exists(standard_ffmpeg) and os.path.exists(ffmpeg_exe):
                try:
                    shutil.copy2(ffmpeg_exe, standard_ffmpeg)
                except Exception:
                    pass
            if os.path.exists(standard_ffmpeg) or os.path.exists(ffmpeg_exe):
                current_path = os.environ.get("PATH", "")
                if ffmpeg_dir not in current_path:
                    os.environ["PATH"] = ffmpeg_dir + os.pathsep + current_path
        except Exception:
            pass

_setup_ffmpeg()

class Config:
    """Configuration class for the SignBridge backend"""
    
    # Server Configuration
    HOST: str = os.getenv("HOST", "127.0.0.1")
    PORT: int = int(os.getenv("PORT", "8000"))
    DEBUG: bool = os.getenv("DEBUG", "true").lower() == "true"
    
    # API Keys and External Services
    GROQ_API_KEY: str = os.getenv("GROQ_API_KEY", "")
    GROQ_API_URL: str = os.getenv("GROQ_API_URL", "https://api.groq.com/openai/v1/chat/completions")
    
    # Pose Generation API
    POSE_API_URL: str = os.getenv(
        "POSE_API_URL",
        "https://us-central1-sign-mt.cloudfunctions.net/spoken_text_to_signed_pose",
    )
    
    # Whisper Model Configuration
    WHISPER_MODEL: str = os.getenv("WHISPER_MODEL", "base")
    WHISPER_DEVICE: str = os.getenv("WHISPER_DEVICE", "cpu")
    
    # CORS Configuration
    @classmethod
    def get_cors_origins(cls) -> List[str]:
        """Parse CORS origins from environment variable"""
        cors_origins = os.getenv("CORS_ORIGINS", '["*"]')
        try:
            # Try to parse as JSON first
            return json.loads(cors_origins)
        except json.JSONDecodeError:
            # Fallback to comma-separated string
            return [origin.strip() for origin in cors_origins.strip('[]').split(',') if origin.strip()]
    
    CORS_ALLOW_CREDENTIALS: bool = os.getenv("CORS_ALLOW_CREDENTIALS", "true").lower() == "true"
    CORS_ALLOW_METHODS: List[str] = ["*"]
    CORS_ALLOW_HEADERS: List[str] = ["*"]
    
    # Logging
    LOG_LEVEL: str = os.getenv("LOG_LEVEL", "DEBUG")
    
    @classmethod
    def validate(cls) -> None:
        """Validate required configuration values"""
        if not cls.GROQ_API_KEY:
            print("Warning: GROQ_API_KEY not set. Text simplification will not work.")
        
        if not cls.POSE_API_URL:
            print("Warning: POSE_API_URL not set. Pose generation will not work.")
    
    @classmethod
    def get_backend_url(cls) -> str:
        """Get the backend URL for frontend configuration"""
        return f"http://{cls.HOST}:{cls.PORT}"

# Create a global config instance
config = Config()

# Validate configuration on import
config.validate() 