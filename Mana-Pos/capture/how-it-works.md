# How it works

Deep mode: what the site's JavaScript is made of and what its start page did while we watched.

## Its JavaScript

Analysed 10 script(s) from https://owner.foodstory.co/: 7 module(s), 10 endpoint(s), 0 route(s).

Evidence ev_7f9d4f2f593e8eaa6a752ba46641e6eccba10b696ec2d2e4d1b0696db94d6437.

```json
{
  "api_operations": [],
  "app_kind": "unknown",
  "bundlers": [],
  "edges": [
    {
      "from": "event:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#C:load",
      "kind": "handled-by",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#B@2"
    },
    {
      "from": "event:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#E:DOMContentLoaded",
      "kind": "handled-by",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#B@2"
    },
    {
      "from": "event:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#n:unload",
      "kind": "handled-by",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#oe@2"
    },
    {
      "from": "event:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#r:abort",
      "kind": "handled-by",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#a@2"
    },
    {
      "from": "event:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#r:readystatechange",
      "kind": "handled-by",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#r.onreadystatechange@2"
    },
    {
      "from": "event:challenges.cloudflare.com/turnstile/v0/api.js#D:click",
      "kind": "handled-by",
      "to": "fn:challenges.cloudflare.com/turnstile/v0/api.js#D.addEventListener(click)@2"
    },
    {
      "from": "event:challenges.cloudflare.com/turnstile/v0/api.js#D:keydown",
      "kind": "handled-by",
      "to": "fn:challenges.cloudflare.com/turnstile/v0/api.js#D.addEventListener(keydown)@2"
    },
    {
      "from": "event:challenges.cloudflare.com/turnstile/v0/api.js#I:click",
      "kind": "handled-by",
      "to": "fn:challenges.cloudflare.com/turnstile/v0/api.js#U@2"
    },
    {
      "from": "event:challenges.cloudflare.com/turnstile/v0/api.js#e:error",
      "kind": "handled-by",
      "to": "fn:challenges.cloudflare.com/turnstile/v0/api.js#e.onerror@2"
    },
    {
      "from": "event:challenges.cloudflare.com/turnstile/v0/api.js#window:DOMContentLoaded",
      "kind": "handled-by",
      "to": "fn:challenges.cloudflare.com/turnstile/v0/api.js#Mi@2"
    },
    {
      "from": "event:challenges.cloudflare.com/turnstile/v0/api.js#window:keydown",
      "kind": "handled-by",
      "to": "fn:challenges.cloudflare.com/turnstile/v0/api.js#i@2"
    },
    {
      "from": "event:challenges.cloudflare.com/turnstile/v0/api.js#window:message",
      "kind": "handled-by",
      "to": "fn:challenges.cloudflare.com/turnstile/v0/api.js#I@2"
    },
    {
      "from": "event:challenges.cloudflare.com/turnstile/v0/api.js#window:mousemove",
      "kind": "handled-by",
      "to": "fn:challenges.cloudflare.com/turnstile/v0/api.js#i@2"
    },
    {
      "from": "event:challenges.cloudflare.com/turnstile/v0/api.js#window:resize",
      "kind": "handled-by",
      "to": "fn:challenges.cloudflare.com/turnstile/v0/api.js#j@2"
    },
    {
      "from": "event:challenges.cloudflare.com/turnstile/v0/api.js#window:touchstart",
      "kind": "handled-by",
      "to": "fn:challenges.cloudflare.com/turnstile/v0/api.js#i@2"
    },
    {
      "from": "event:owner.foodstory.co/js/validation/owner/login.js#$(#loginForm).bootstrapValidator():success.form.bv",
      "kind": "handled-by",
      "to": "fn:owner.foodstory.co/js/validation/owner/login.js#$(#loginForm).bootstrapValidator().on(success.form.bv)@103"
    },
    {
      "from": "event:owner.foodstory.co/js/validation/owner/login.js#document:DOMContentLoaded",
      "kind": "handled-by",
      "to": "fn:owner.foodstory.co/js/validation/owner/login.js#document.addEventListener(DOMContentLoaded)@78"
    },
    {
      "from": "event:owner.foodstory.co/js/validation/owner/login.js#toggle:click",
      "kind": "handled-by",
      "to": "fn:owner.foodstory.co/js/validation/owner/login.js#togglePassword@54"
    },
    {
      "from": "event:owner.foodstory.co/plugins/bootstrap-validator/js/bootstrapValidator.min.js#m.off(focus.container.bv).on(focus.container.bv).off(blur.container.bv):blur.container.bv",
      "kind": "handled-by",
      "to": "fn:owner.foodstory.co/plugins/bootstrap-validator/js/bootstrapValidator.min.js#m.off(focus.container.bv).on(focus.container.bv).off(blur.container.bv).on(blur.container.bv)@11"
    },
    {
      "from": "event:owner.foodstory.co/plugins/bootstrap-validator/js/bootstrapValidator.min.js#m.off(focus.container.bv):focus.container.bv",
      "kind": "handled-by",
      "to": "fn:owner.foodstory.co/plugins/bootstrap-validator/js/bootstrapValidator.min.js#m.off(focus.container.bv).on(focus.container.bv)@11"
    },
    {
      "from": "event:owner.foodstory.co/plugins/bootstrap-validator/js/bootstrapValidator.min.js#this.$form.attr(novalidate).addClass():submit.bv",
      "kind": "handled-by",
      "to": "fn:owner.foodstory.co/plugins/bootstrap-validator/js/bootstrapValidator.min.js#this.$form.attr(novalidate).addClass().on(submit.bv)@11"
    },
    {
      "from": "event:owner.foodstory.co/plugins/bootstrap/js/bootstrap.min.js#a().addClass(dropdown-backdrop).insertAfter():click",
      "kind": "handled-by",
      "to": "fn:owner.foodstory.co/plugins/bootstrap/js/bootstrap.min.js#s@6"
    },
    {
      "from": "event:owner.foodstory.co/plugins/bootstrap/js/bootstrap.min.js#a().on(click.bs.dropdown.data-api).on(click.bs.dropdown.data-api).on(click.bs.dropdown.data-api):keydown.bs.dropdown.data-api",
      "kind": "handled-by",
      "to": "fn:owner.foodstory.co/plugins/bootstrap/js/bootstrap.min.js#r@6"
    },
    {
      "from": "event:owner.foodstory.co/plugins/bootstrap/js/bootstrap.min.js#a().on(click.bs.dropdown.data-api).on(click.bs.dropdown.data-api):click.bs.dropdown.data-api",
      "kind": "handled-by",
      "to": "fn:owner.foodstory.co/plugins/bootstrap/js/bootstrap.min.js#r@6"
    },
    {
      "from": "event:owner.foodstory.co/plugins/bootstrap/js/bootstrap.min.js#a():click.bs.dropdown.data-api",
      "kind": "handled-by",
      "to": "fn:owner.foodstory.co/plugins/bootstrap/js/bootstrap.min.js#s@6"
    },
    {
      "from": "event:owner.foodstory.co/plugins/bootstrap/js/bootstrap.min.js#l():load",
      "kind": "handled-by",
      "to": "fn:owner.foodstory.co/plugins/bootstrap/js/bootstrap.min.js#l().on(load)@6"
    },
    {
      "from": "event:owner.foodstory.co/plugins/bootstrap/js/bootstrap.min.js#p():load",
      "kind": "handled-by",
      "to": "fn:owner.foodstory.co/plugins/bootstrap/js/bootstrap.min.js#p().on(load)@6"
    },
    {
      "from": "event:owner.foodstory.co/plugins/bootstrap/js/bootstrap.min.js#s():click",
      "kind": "handled-by",
      "to": "fn:owner.foodstory.co/plugins/bootstrap/js/bootstrap.min.js#e@6"
    },
    {
      "from": "event:owner.foodstory.co/plugins/bootstrap/js/bootstrap.min.js#s():click.bs.alert.data-api",
      "kind": "handled-by",
      "to": "fn:owner.foodstory.co/plugins/bootstrap/js/bootstrap.min.js#e@6"
    },
    {
      "from": "event:owner.foodstory.co/plugins/bootstrap/js/bootstrap.min.js#s():load.bs.scrollspy.data-api",
      "kind": "handled-by",
      "to": "fn:owner.foodstory.co/plugins/bootstrap/js/bootstrap.min.js#s().on(load.bs.scrollspy.data-api)@6"
    },
    {
      "from": "event:owner.foodstory.co/plugins/bootstrap/js/bootstrap.min.js#this.$dialog:mousedown.dismiss.bs.modal",
      "kind": "handled-by",
      "to": "fn:owner.foodstory.co/plugins/bootstrap/js/bootstrap.min.js#this.$dialog.on(mousedown.dismiss.bs.modal)@6"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#$@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#m@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#$@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#t@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#$@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#w@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#Be@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#Ie@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#Be@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#ie@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#Bt@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#l@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#CHILD@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#se.error@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#CLASS@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#m@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#Ce@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#le@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#D@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#S.filter@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#D@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#m@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#Deferred@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#S.Callbacks@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#Deferred@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#a.promise@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#Dt@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#i@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#Dt@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#w@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#Ee@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#Ce@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#Ee@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#be@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#Ee@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#we@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#Ee@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#xe@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#I@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#m@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#PSEUDO@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#a@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#PSEUDO@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#h@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#PSEUDO@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#le@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#PSEUDO@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#se.error@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#Pe@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#S._evalUrl@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#Pe@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#b@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#Pe@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#m@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#Pe@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#ve@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#Pe@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#xe@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#Re@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#S.filter@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#Re@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#ie@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#Re@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#ve@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#Re@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#ye@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#S.expr.pseudos.hidden@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#S.expr.pseudos.visible@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#S.fn.extend@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#m@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#S.fn.init@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#S.parseHTML@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#S.fn.init@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#e@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#S.fn.init@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#m@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#S.fn.load@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#m@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#S.fn.load@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#vt@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#S.fx.start@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#st@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#S.fx.tick@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#S.fx.stop@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#S.fx.timer@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#S.fx.start@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#S.param@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#Dt@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#S.parseHTML@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#S@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#S.parseHTML@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#xe@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#S.proxy@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#m@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#S.speed@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#m@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#T.abort@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#l@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#Te@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#n@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#Ze@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#A@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#Ze@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#Be@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#Ze@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#Ie@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#Ze@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#Ke@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#_default@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#A@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#_queueHooks@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#S.Callbacks@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#a.catch@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#a.then@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#a.empty.fire@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#s@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#a@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#ft@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#a@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#t@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#abort@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#i@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#abort@2",
      "kind": "calls",
      "to": "fn:ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js#o@2"
    },
    {
      "from": "fn:ajax.googleapis.com/ajax/
```

## Ten seconds of it

Watched https://owner.foodstory.co/ for 10000ms: 1 request outline(s), 2 console entr(y/ies).

Evidence ev_2a17ec185e9c1d1ec645eb98461233343b9e08108d3ccaeaae6a355c0bcd41f0.

```json
{
  "accessibility": null,
  "console": {
    "count": 2,
    "entries": [
      {
        "level": "verbose",
        "source": "recommendation"
      },
      {
        "level": "warning",
        "source": "other"
      }
    ],
    "has_text": false
  },
  "dom": {
    "attribute_names": [
      "action",
      "alt",
      "aria-hidden",
      "aria-label",
      "aria-labelledby",
      "async",
      "charset",
      "class",
      "content",
      "crossorigin",
      "data-before-interactive-callback",
      "data-bv-field",
      "data-bv-for",
      "data-bv-result",
      "data-bv-validator",
      "data-callback",
      "data-cf-beacon",
      "data-dismiss",
      "data-error-callback",
      "data-expired-callback",
      "data-language",
      "data-sitekey",
      "data-unsupported-callback",
      "defer",
      "href",
      "id",
      "integrity",
      "media",
      "method",
      "name",
      "novalidate",
      "placeholder",
      "rel",
      "role",
      "sizes",
      "src",
      "style",
      "tabindex",
      "type",
      "value",
      "width"
    ],
    "elements_by_name": {
      "a": 2,
      "body": 1,
      "br": 1,
      "button": 5,
      "div": 32,
      "form": 1,
      "h4": 2,
      "head": 1,
      "html": 1,
      "i": 1,
      "img": 3,
      "input": 5,
      "link": 11,
      "meta": 5,
      "script": 13,
      "small": 3,
      "span": 4,
      "style": 1,
      "title": 1
    },
    "text_nodes": 20,
    "total_nodes": 122,
    "truncated": false
  },
  "dropped_events": 0,
  "frame_origins": [
    "https://owner.foodstory.co"
  ],
  "network": {
    "request_count": 1,
    "requests": [
      {
        "initiator": "script",
        "method": "POST",
        "mime_type": "text/plain",
        "response_headers": {
          "credentials_present": [],
          "kept": {
            "access-control-allow-credentials": {
              "value_length": 4
            },
            "access-control-allow-origin": {
              "value_length": 26
            },
            "alt-svc": {
              "value_length": 46
            },
            "cache-control": "no-cache, no-store, must-revalidate",
            "content-length": "0",
            "content-security-policy-report-only": "script-src 'none'; form-action 'none'; frame-src 'none'; report-uri https://csp.withgoogle.com/csp/scaffolding/ascnsrsggc:156:0",
            "content-type": "text/plain",
            "cross-origin-opener-policy-report-only": {
              "value_length": 39
            },
            "cross-origin-resource-policy": "cross-origin",
            "date": {
              "value_length": 29
            },
            "expires": {
              "value_length": 29
            },
            "pragma": {
              "value_length": 8
            },
            "report-to": {
              "value_length": 141
            },
            "server": {
              "value_length": 6
            }
          }
        },
        "status": 204,
        "type": "Fetch",
        "url": "https://www.google-analytics.com/g/collect?v=2&tid=G-TXD84XT9H1&gtm=45je6c41v890860263za200zd890860263xf1&_p=1796706300695&gcd=13l3l3l3l1l1&npa=0&dma=0&_eu=AEAAAAQ&ae=a&cid=1127294495.1796706259&frm=0&ngs=1&pscdl=noapi&rcb=16&sr=800x600&uaa=x86&uab=64&uafvl=Chromium%3B158.0.8127.108%7CNot.A%252FBrand%3B24.0.0.0%7CGoogle%2520Chrome%3B158.0.8127.108&uam=&uamb=0&uap=Windows&uapv=19.0.0&uaw=0&ul=th-th&_s=2&tag_exp=115616986~115938465~115938468~120213116~120385422~124324574~124324582~124664543&sid=1796706258&sct=1&seg=1&dl=https%3A%2F%2Fowner.foodstory.co%2F&dt=Wongnai%20POS%20%3A%3A%20Owner&en=scroll&epn.percent_scrolled=90&tfd=5704"
      }
    ]
  },
  "origin": "https://owner.foodstory.co/",
  "resources": [
    {
      "mime_type": "text/css",
      "type": "Stylesheet",
      "url": "https://owner.foodstory.co/plugins/bootstrap/css/bootstrap.min.css"
    },
    {
      "mime_type": "image/svg+xml",
      "type": "Image",
      "url": "https://owner.foodstory.co/images/logo_login/wma_logo.svg"
    },
    {
      "mime_type": "text/css",
      "type": "Stylesheet",
      "url": "https://owner.foodstory.co/plugins/bootstrap-validator/css/bootstrapValidator.min.css"
    },
    {
      "mime_type": "application/javascript",
      "type": "Script",
      "url": "https://challenges.cloudflare.com/turnstile/v0/api.js"
    },
    {
      "mime_type": "application/octet-stream",
      "type": "Font",
      "url": "https://owner.foodstory.co/plugins/font-awesome/fonts/fontawesome-webfont.woff2?v=4.5.0"
    },
    {
      "mime_type": "application/javascript",
      "type": "Script",
      "url": "https://owner.foodstory.co/js/package-status-banner.js?1796706301"
    },
    {
      "mime_type": "text/javascript",
      "type": "Script",
      "url": "https://static.cloudflareinsights.com/beacon.min.js/vce701823e78c4301a35b7e07294d87301792088814092"
    },
    {
      "mime_type": "text/css",
      "type": "Stylesheet",
      "url": "https://owner.foodstory.co/css/wnds2-hex-code.css"
    },
    {
      "mime_type": "application/javascript",
      "type": "Script",
      "url": "https://owner.foodstory.co/plugins/bootstrap/js/bootstrap.min.js"
    },
    {
      "mime_type": "application/javascript",
      "type": "Script",
      "url": "https://owner.foodstory.co/js/token-handoff.js?1796706301"
    },
    {
      "mime_type": "text/css",
      "type": "Stylesheet",
      "url": "https://owner.foodstory.co/css/Owner/login.css?1796706301"
    },
    {
      "mime_type": "image/svg+xml",
      "type": "Image",
      "url": "https://owner.foodstory.co/images/logo/wongnai_pos_logo.svg"
    },
    {
      "mime_type": "text/javascript",
      "type": "Script",
      "url": "https://ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js"
    },
    {
      "mime_type": "text/css",
      "type": "Stylesheet",
      "url": "https://owner.foodstory.co/plugins/font-awesome/css/font-awesome.css"
    },
    {
      "mime_type": "application/javascript",
      "type": "Script",
      "url": "https://owner.foodstory.co/plugins/bootstrap-validator/js/bootstrapValidator.min.js?v=posc30466"
    },
    {
      "mime_type": "application/javascript",
      "type": "Script",
      "url": "https://owner.foodstory.co/js/validation/owner/login.js?updated=1796706301"
    },
    {
      "mime_type": "image/gif",
      "type": "Image",
      "url": "https://owner.foodstory.co/images/loading-blue.gif"
    },
    {
      "mime_type": "application/javascript",
      "type": "Script",
      "url": "https://www.googletagmanager.com/gtag/js?id=G-TXD84XT9H1"
    }
  ],
  "scripts": [
    {
      "length": 27,
      "source_map_url": null,
      "url": "https://owner.foodstory.co/"
    },
    {
      "length": 89493,
      "source_map_url": null,
      "url": "https://ajax.googleapis.com/ajax/libs/jquery/3.5.0/jquery.min.js"
    },
    {
      "length": 39680,
      "source_map_url": null,
      "url": "https://owner.foodstory.co/plugins/bootstrap/js/bootstrap.min.js"
    },
    {
      "length": 111038,
      "source_map_url": null,
      "url": "https://owner.foodstory.co/plugins/bootstrap-validator/js/bootstrapValidator.min.js?v=posc30466"
    },
    {
      "length": 31853,
      "source_map_url": null,
      "url": "https://static.cloudflareinsights.com/beacon.min.js/vce701823e78c4301a35b7e07294d87301792088814092"
    },
    {
      "length": 86968,
      "source_map_url": null,
      "url": "https://challenges.cloudflare.com/turnstile/v0/api.js"
    },
    {
      "length": 519053,
      "source_map_url": null,
      "url": "https://www.googletagmanager.com/gtag/js?id=G-TXD84XT9H1"
    },
    {
      "length": 2896,
      "source_map_url": null,
      "url": "https://owner.foodstory.co/js/token-handoff.js?1796706301"
    },
    {
      "length": 7317,
      "source_map_url": null,
      "url": "https://owner.foodstory.co/js/validation/owner/login.js?updated=1796706301"
    },
    {
      "length": 21921,
      "source_map_url": null,
      "url": "https://owner.foodstory.co/js/package-status-banner.js?1796706301"
    }
  ],
  "scripts_truncated": false,
  "secret_redactions": 0,
  "storage_keys": null,
  "watch_ms": 10000,
  "websockets": {
    "connections": [],
    "frames": []
  }
}
```
