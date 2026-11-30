from typing import ClassVar

from django.db import models


class Item(models.Model):
    """A stocked product. Uniqueness of `sku` and non-negative `quantity` are database guarantees."""

    name = models.CharField(max_length=255)
    sku = models.CharField(max_length=255, unique=True)
    quantity = models.PositiveIntegerField()

    class Meta:
        constraints: ClassVar[list[models.BaseConstraint]] = [
            models.CheckConstraint(condition=models.Q(quantity__gte=0), name="item_quantity_gte_0"),
        ]

    def __str__(self) -> str:
        return self.sku
