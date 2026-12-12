"""
Logging Configuration
"""

import logging
import os
from app.core.config import settings


def configure_logging():
    """Configure application logging"""
    os.makedirs("logs", exist_ok=True)
    root_logger = logging.getLogger()
    if not root_logger.handlers:
        logging.basicConfig(
            level=settings.LOG_LEVEL,
            format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
            handlers=[
                logging.StreamHandler(),
                logging.FileHandler("logs/threatweave.log"),
            ],
        )
    return logging.getLogger("threatweave")


logger = configure_logging()
