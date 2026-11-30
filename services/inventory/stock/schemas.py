from typing import Annotated

from ninja import Schema
from pydantic import Field


class ItemIn(Schema):
    name: Annotated[str, Field(min_length=1)]
    sku: Annotated[str, Field(min_length=1)]
    # strict: rejects 1.5 and "abc" (and "5") instead of coercing them
    quantity: Annotated[int, Field(strict=True, ge=0)]


class ItemOut(Schema):
    id: int
    name: str
    sku: str
    quantity: int
