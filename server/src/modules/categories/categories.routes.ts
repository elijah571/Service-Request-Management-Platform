import { Router } from "express";
import * as controller from "./categories.controller";
import { authorize } from "../../middleware/authorize";
import { validate } from "../../middleware/validate";
import { categoryIdSchema, createCategorySchema, listCategoriesQuerySchema, updateCategorySchema } from "./categories.schemas";

export const categoriesRouter = Router();

categoriesRouter.get("/", validate({ query: listCategoriesQuerySchema }), controller.list);
categoriesRouter.post("/", authorize("ADMIN"), validate({ body: createCategorySchema }), controller.create);
categoriesRouter.patch("/:id", authorize("ADMIN"), validate({ params: categoryIdSchema, body: updateCategorySchema }), controller.update);
