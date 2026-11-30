from typing import Annotated

from django.db import IntegrityError, transaction
from django.http import HttpRequest
from ninja import Query, Router, Status
from psycopg.errors import UniqueViolation

from core.errors import ConflictError
from stock.models import Item
from stock.schemas import ItemIn, ItemOut

router = Router(tags=["stock"])


@router.post("/items", response={201: ItemOut})
def create_item(request: HttpRequest, payload: ItemIn) -> Status[Item]:
    """Record an Item. SKU uniqueness is the database's: a concurrent duplicate is a 409, not a 500."""
    try:
        with transaction.atomic():
            item = Item.objects.create(**payload.model_dump())
    except IntegrityError as exc:
        if isinstance(exc.__cause__, UniqueViolation):
            raise ConflictError(f"item with sku '{payload.sku}' already exists") from exc
        raise
    return Status(201, item)


@router.get("/items/low-stock", response=list[ItemOut])
def low_stock(request: HttpRequest, threshold: Annotated[int, Query(ge=0)] = 5) -> list[Item]:
    """Items strictly below `threshold`, lowest stock first."""
    return list(Item.objects.filter(quantity__lt=threshold).order_by("quantity", "id"))


@router.get("/items", response=list[ItemOut])
def list_items(request: HttpRequest) -> list[Item]:
    return list(Item.objects.order_by("id"))
