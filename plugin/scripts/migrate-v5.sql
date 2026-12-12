-- Run against a new v6, with the v5 snapshot attached as "old".
INSERT INTO tasks(id,name,area,difficulty,daytime,sticker,goal,position,pool,current_variant,after_id,variants,is_archived)
SELECT id,name,area,difficulty,daytime,sticker,goal,sort_order,pool,current_variant,after_id,
  (SELECT json_group_array(name ORDER BY position) FROM old.task_variants WHERE task_id=t.id),has_archived
FROM old.tasks t ORDER BY rowid;
INSERT INTO task_subtasks(task_id,position,child_id) SELECT * FROM old.task_subtasks;
INSERT INTO task_occurrences(id,task_id,parent,position,raw,date,status)
  SELECT id,task_id,parent,position,raw,day,status FROM old.task_occurrences;
UPDATE sqlite_sequence SET seq=max(seq,coalesce((SELECT seq FROM old.sqlite_sequence WHERE name='task_occurrences'),0))
  WHERE name='task_occurrences';

INSERT INTO products SELECT id,name,type,deleted FROM old.products ORDER BY rowid;
INSERT INTO product_marks SELECT * FROM old.product_marks;
INSERT INTO shopping_list SELECT CAST(substr(id,2) AS INTEGER),product_id,done FROM old.shopping_list;
INSERT INTO shopping_needs SELECT CAST(substr(list_id,2) AS INTEGER),position,dish,amount FROM old.shopping_needs;
INSERT INTO dishes SELECT id,name,type,link,deleted FROM old.dishes ORDER BY rowid;
INSERT INTO dish_ingredients(dish_id,position,product_id,amount_value,amount_to,amount_unit,amount_text,amount_approximate)
  SELECT dish_id,position,product_id,amount_value,amount_to,amount_unit,amount_text,amount_approximate
  FROM old.dish_ingredients;
CREATE TEMP VIEW alternatives AS SELECT a.*,
  (SELECT max(i.position) FROM old.dish_ingredients i WHERE i.dish_id=a.dish_id)
    + row_number() OVER (PARTITION BY dish_id ORDER BY ingredient_position,position) AS new_position
  FROM old.dish_ingredient_alternatives a;
INSERT INTO dish_ingredients(dish_id,position,product_id,amount_value,amount_to,amount_unit,amount_text,amount_approximate)
  SELECT dish_id,new_position,product_id,amount_value,amount_to,amount_unit,amount_text,amount_approximate
  FROM alternatives;
INSERT INTO dish_ingredient_alternatives SELECT dish_id,ingredient_position,new_position FROM alternatives;
INSERT INTO food_days SELECT day,note FROM old.food_days ORDER BY rowid;
INSERT INTO food_meals SELECT day,position,product_id,dish_id FROM old.food_meals ORDER BY rowid;
INSERT INTO weight_measurements SELECT id,date,kg FROM old.weight_measurements ORDER BY rowid;
INSERT INTO journals SELECT * FROM old.journals ORDER BY rowid;
INSERT INTO journal_entries SELECT journal_id,day,level,reasons FROM old.journal_entries ORDER BY rowid;
