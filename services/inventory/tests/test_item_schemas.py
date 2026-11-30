"""ItemIn validation without HTTP or a database (AC-1.3, AC-1.4, AC-1.5)."""

import pytest
from pydantic import ValidationError

from stock.schemas import ItemIn


def test_zero_quantity_is_valid():
    assert ItemIn(name="Bolt", sku="A-1", quantity=0).quantity == 0


@pytest.mark.parametrize("quantity", [-1, 1.5, "abc", "5"])
def test_quantity_must_be_a_non_negative_integer(quantity):
    with pytest.raises(ValidationError):
        ItemIn.model_validate({"name": "Bolt", "sku": "A-1", "quantity": quantity})


@pytest.mark.parametrize("field", ["name", "sku"])
def test_name_and_sku_must_not_be_empty(field):
    data = {"name": "Bolt", "sku": "A-1", "quantity": 1, field: ""}
    with pytest.raises(ValidationError):
        ItemIn.model_validate(data)
