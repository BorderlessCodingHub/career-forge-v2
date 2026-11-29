"""Optional Pydantic v2 demonstration; not required for the standard-library lab."""
from pydantic import BaseModel, ConfigDict, Field

class ReadDocumentInput(BaseModel):
    model_config = ConfigDict(strict=True, extra='forbid')
    document_id: str = Field(min_length=1, max_length=128)

if __name__ == '__main__':
    print(ReadDocumentInput.model_validate({'document_id':'ops-runbook'}))
